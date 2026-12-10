-- BYAKUGAN — socle de synchronisation (migration 0001)
-- Magasin d'objets générique + journal d'opérations idempotent + conflits.
-- Toutes les tables sont isolées par owner_id = auth.uid() (RLS).

create extension if not exists pgcrypto;

-- Types d'objets autorisés (identifiants internes stables, indépendants des libellés UI).
create or replace function public.byk_allowed_types() returns text[]
language sql immutable as $$
  select array[
    'thought','knowledge','source','question','review','skill',
    'vision','goal','project','milestone','action','mission',
    'decision','routine','occurrence','session','review_log',
    'measure','variable','relation','proof','setting','profile_entry',
    'principle','journal','core_exchange','attachment','notification_pref'
  ]::text[]
$$;

-- Séquence globale : chaque écriture acceptée reçoit une révision serveur croissante.
create sequence if not exists public.byk_rev_seq;

create table if not exists public.objects (
  id          uuid primary key,
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type        text not null,
  data        jsonb not null default '{}'::jsonb,
  natural_key text,                       -- clé métier (occurrence, jalon de révision) : anti-doublon interappareil
  rev         bigint not null,            -- révision serveur (curseur de PULL)
  deleted     boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by_op uuid,
  updated_by_op uuid,
  constraint objects_type_ok check (type = any(public.byk_allowed_types())),
  constraint objects_data_is_object check (jsonb_typeof(data) = 'object'),
  constraint objects_data_size check (pg_column_size(data) <= 262144)
);
create index if not exists objects_owner_rev on public.objects(owner_id, rev);
create unique index if not exists objects_owner_natural_key
  on public.objects(owner_id, type, natural_key) where natural_key is not null;

-- Journal des opérations appliquées : garantit l'idempotence (même op_id = même résultat).
create table if not exists public.sync_ops (
  op_id      uuid primary key,
  owner_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  object_id  uuid not null,
  result     jsonb not null,
  applied_at timestamptz not null default now()
);
create index if not exists sync_ops_owner on public.sync_ops(owner_id, applied_at);

-- Conflits non résolus automatiquement : les deux versions sont conservées.
create table if not exists public.sync_conflicts (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  object_id   uuid not null,
  op_id       uuid not null,
  kind        text not null,               -- field | deleted_remotely | modified_remotely
  fields      jsonb not null,              -- {champ: {base, local, remote}}
  created_at  timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists sync_conflicts_owner on public.sync_conflicts(owner_id, resolved_at);

alter table public.objects enable row level security;
alter table public.sync_ops enable row level security;
alter table public.sync_conflicts enable row level security;

drop policy if exists objects_owner on public.objects;
create policy objects_owner on public.objects for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists sync_ops_owner on public.sync_ops;
create policy sync_ops_owner on public.sync_ops for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists sync_conflicts_owner on public.sync_conflicts;
create policy sync_conflicts_owner on public.sync_conflicts for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

revoke all on public.objects, public.sync_ops, public.sync_conflicts from anon;
grant select, insert, update on public.objects, public.sync_ops, public.sync_conflicts to authenticated;
grant usage on sequence public.byk_rev_seq to authenticated;

-- PUSH : applique un lot d'opérations de façon atomique et idempotente.
-- op = {op_id, object_id, type, kind: 'upsert'|'delete', base_rev, patch:{..}, base:{..}, natural_key}
create or replace function public.byk_push(ops jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  op jsonb;
  prev jsonb;
  cur public.objects%rowtype;
  found_row boolean;
  k text;
  patch jsonb;
  base jsonb;
  applied jsonb;
  conflicts jsonb;
  new_rev bigint;
  res jsonb;
  results jsonb := '[]'::jsonb;
  existing_id uuid;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if jsonb_typeof(ops) <> 'array' or jsonb_array_length(ops) > 500 then
    raise exception 'invalid_batch';
  end if;
  -- Sérialise les écritures d'un même propriétaire : les révisions sont visibles dans l'ordre.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  for op in select * from jsonb_array_elements(ops) loop
    -- Idempotence : une opération déjà appliquée renvoie son résultat initial.
    select result into prev from public.sync_ops where op_id = (op->>'op_id')::uuid and owner_id = uid;
    if found then
      results := results || jsonb_build_array(prev || jsonb_build_object('replayed', true));
      continue;
    end if;

    if (op->>'kind') not in ('upsert','delete') then raise exception 'invalid_kind'; end if;
    if not ((op->>'type') = any(public.byk_allowed_types())) then raise exception 'invalid_type'; end if;
    patch := coalesce(op->'patch', '{}'::jsonb);
    base  := coalesce(op->'base', '{}'::jsonb);
    if jsonb_typeof(patch) <> 'object' or jsonb_typeof(base) <> 'object' then raise exception 'invalid_patch'; end if;

    select * into cur from public.objects where id = (op->>'object_id')::uuid for update;
    found_row := found;
    if found_row and cur.owner_id <> uid then
      raise exception 'forbidden';
    end if;

    -- Clé métier : si un autre appareil a déjà créé le même objet métier (ex. occurrence du jour),
    -- on rattache l'opération à l'objet existant au lieu de créer un doublon.
    if not found_row and op ? 'natural_key' and (op->>'natural_key') is not null then
      select id into existing_id from public.objects
        where owner_id = uid and type = op->>'type' and natural_key = op->>'natural_key';
      if existing_id is not null then
        select * into cur from public.objects where id = existing_id for update;
        found_row := true;
      end if;
    end if;

    applied := '{}'::jsonb;
    conflicts := '{}'::jsonb;
    new_rev := nextval('public.byk_rev_seq');

    if not found_row then
      if op->>'kind' = 'delete' then
        -- Suppression d'un objet jamais reçu : on enregistre un marqueur pour bloquer toute réapparition.
        insert into public.objects(id, owner_id, type, data, natural_key, rev, deleted, created_by_op, updated_by_op)
          values ((op->>'object_id')::uuid, uid, op->>'type', '{}'::jsonb, op->>'natural_key', new_rev, true,
                  (op->>'op_id')::uuid, (op->>'op_id')::uuid);
        res := jsonb_build_object('op_id', op->>'op_id', 'object_id', op->>'object_id', 'status', 'applied', 'rev', new_rev);
      else
        insert into public.objects(id, owner_id, type, data, natural_key, rev, created_by_op, updated_by_op)
          values ((op->>'object_id')::uuid, uid, op->>'type', patch, op->>'natural_key', new_rev,
                  (op->>'op_id')::uuid, (op->>'op_id')::uuid);
        res := jsonb_build_object('op_id', op->>'op_id', 'object_id', op->>'object_id', 'status', 'applied', 'rev', new_rev);
      end if;
    elsif cur.deleted then
      -- Objet supprimé ailleurs : une modification concurrente devient un conflit explicite.
      if op->>'kind' = 'delete' then
        res := jsonb_build_object('op_id', op->>'op_id', 'object_id', cur.id, 'status', 'applied', 'rev', cur.rev);
        new_rev := null;
      else
        insert into public.sync_conflicts(owner_id, object_id, op_id, kind, fields)
          values (uid, cur.id, (op->>'op_id')::uuid, 'deleted_remotely', jsonb_build_object('local', patch));
        res := jsonb_build_object('op_id', op->>'op_id', 'object_id', cur.id, 'status', 'conflict',
                                  'conflict_kind', 'deleted_remotely', 'rev', cur.rev);
        new_rev := null;
      end if;
    elsif op->>'kind' = 'delete' then
      if (op->>'base_rev') is not null and (op->>'base_rev')::bigint < cur.rev
         and coalesce(cur.updated_by_op::text,'') <> coalesce(op->>'op_id','') then
        -- Modifié ailleurs depuis la dernière lecture : on ne supprime pas silencieusement.
        insert into public.sync_conflicts(owner_id, object_id, op_id, kind, fields)
          values (uid, cur.id, (op->>'op_id')::uuid, 'modified_remotely', jsonb_build_object('remote', cur.data));
        res := jsonb_build_object('op_id', op->>'op_id', 'object_id', cur.id, 'status', 'conflict',
                                  'conflict_kind', 'modified_remotely', 'rev', cur.rev);
        new_rev := null;
      else
        update public.objects set deleted = true, data = '{}'::jsonb, rev = new_rev, updated_at = now(),
               updated_by_op = (op->>'op_id')::uuid where id = cur.id;
        res := jsonb_build_object('op_id', op->>'op_id', 'object_id', cur.id, 'status', 'applied', 'rev', new_rev);
      end if;
    else
      -- Fusion champ par champ. Un champ n'est appliqué que si la valeur serveur est encore
      -- celle sur laquelle l'appareil s'est basé (ou si les deux valeurs sont déjà identiques).
      for k in select jsonb_object_keys(patch) loop
        -- base_rev absent (création concurrente via clé métier) : base vide, donc une valeur
        -- distante différente devient un conflit au lieu d'être écrasée.
        if ((op->>'base_rev') is not null and (op->>'base_rev')::bigint >= cur.rev)
           or coalesce(cur.data->k, 'null'::jsonb) = coalesce(base->k, 'null'::jsonb)
           or coalesce(cur.data->k, 'null'::jsonb) = coalesce(patch->k, 'null'::jsonb) then
          applied := applied || jsonb_build_object(k, patch->k);
        else
          conflicts := conflicts || jsonb_build_object(k, jsonb_build_object(
            'base', base->k, 'local', patch->k, 'remote', cur.data->k));
        end if;
      end loop;

      if applied <> '{}'::jsonb then
        update public.objects
           set data = cur.data || applied,
               rev = new_rev, updated_at = now(), updated_by_op = (op->>'op_id')::uuid
         where id = cur.id;
      else
        new_rev := null;
      end if;

      if conflicts <> '{}'::jsonb then
        insert into public.sync_conflicts(owner_id, object_id, op_id, kind, fields)
          values (uid, cur.id, (op->>'op_id')::uuid, 'field', conflicts);
        res := jsonb_build_object('op_id', op->>'op_id', 'object_id', cur.id, 'status', 'conflict',
                                  'conflict_kind', 'field', 'fields', conflicts,
                                  'rev', coalesce(new_rev, cur.rev));
      else
        res := jsonb_build_object('op_id', op->>'op_id', 'object_id', cur.id, 'status', 'applied',
                                  'rev', coalesce(new_rev, cur.rev));
      end if;
    end if;

    insert into public.sync_ops(op_id, owner_id, object_id, result)
      values ((op->>'op_id')::uuid, uid, (res->>'object_id')::uuid, res);
    results := results || jsonb_build_array(res);
  end loop;

  return jsonb_build_object('results', results);
end;
$$;

-- PULL : changements depuis un curseur de révision, par pages.
create or replace function public.byk_pull(since bigint, max_rows int default 500)
returns setof public.objects
language sql
security invoker
stable
set search_path = public
as $$
  select * from public.objects
   where owner_id = auth.uid() and rev > since
   order by rev asc
   limit least(greatest(max_rows, 1), 1000)
$$;

grant execute on function public.byk_push(jsonb) to authenticated;
grant execute on function public.byk_pull(bigint, int) to authenticated;
revoke execute on function public.byk_push(jsonb) from anon, public;
revoke execute on function public.byk_pull(bigint, int) from anon, public;
