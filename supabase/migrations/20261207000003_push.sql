-- Lot 4 — notifications push serveur (RLY01…RLY09).
-- Abonnements par appareil (non synchronisés comme données métier), journal d'envoi pour dédoublonner,
-- clés VAPID générées par la fonction serveur elle-même (jamais transmises hors de Supabase).

create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now(),
  last_ok_at  timestamptz,
  failures    int not null default 0
);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_sub_select on public.push_subscriptions;
drop policy if exists push_sub_insert on public.push_subscriptions;
drop policy if exists push_sub_delete on public.push_subscriptions;
create policy push_sub_select on public.push_subscriptions for select to authenticated using (owner_id = auth.uid());
create policy push_sub_insert on public.push_subscriptions for insert to authenticated with check (owner_id = auth.uid());
create policy push_sub_delete on public.push_subscriptions for delete to authenticated using (owner_id = auth.uid());
revoke all on public.push_subscriptions from anon;
grant select, insert, delete on public.push_subscriptions to authenticated;

-- Journal d'envoi : accès serveur uniquement (RLS sans politique).
create table if not exists public.notification_log (
  owner_id   uuid not null references auth.users(id) on delete cascade,
  dedupe_key text not null,
  category   text not null,
  ordinary   boolean not null default true,
  sent_at    timestamptz not null default now(),
  primary key (owner_id, dedupe_key)
);
alter table public.notification_log enable row level security;
revoke all on public.notification_log from anon, authenticated;

create schema if not exists byk_private;
revoke all on schema byk_private from public;
create table if not exists byk_private.push_keys (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_key text not null,
  created_at timestamptz not null default now()
);
revoke all on byk_private.push_keys from public;
