-- Recette SQL des règles SYN (exécutée par scripts/test-sql.sh).
\set A '11111111-1111-1111-1111-111111111111'
\set B '22222222-2222-2222-2222-222222222222'
set role authenticated;

create or replace function pg_temp.check(cond boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'ÉCHEC: %', label; end if;
  raise notice 'OK: %', label;
end $$;

-- === Compte A ===
select set_config('request.jwt.claim.sub', :'A', false);

-- SYN-01/03 : création puis rejeu de la même opération -> un seul objet, même résultat.
select pg_temp.check(
  (public.byk_push('[{"op_id":"a0000000-0000-0000-0000-000000000001","object_id":"0b000000-0000-0000-0000-000000000001","type":"thought","kind":"upsert","base_rev":null,"patch":{"text":"Pensée hors ligne"},"base":{}}]')->'results'->0->>'status') = 'applied',
  'SYN-01 création appliquée');
select pg_temp.check(
  (public.byk_push('[{"op_id":"a0000000-0000-0000-0000-000000000001","object_id":"0b000000-0000-0000-0000-000000000001","type":"thought","kind":"upsert","base_rev":null,"patch":{"text":"Pensée hors ligne"},"base":{}}]')->'results'->0->>'replayed') = 'true',
  'SYN-03 rejeu idempotent');
select pg_temp.check((select count(*) from public.objects where id='0b000000-0000-0000-0000-000000000001') = 1, 'SYN-03 un seul objet');

-- Révision de départ
select rev as r1 from public.objects where id='0b000000-0000-0000-0000-000000000001' \gset

-- SYN-05 : deux appareils modifient des champs différents à partir de la même révision -> fusion.
select public.byk_push(format('[{"op_id":"a0000000-0000-0000-0000-000000000002","object_id":"0b000000-0000-0000-0000-000000000001","type":"thought","kind":"upsert","base_rev":%s,"patch":{"title":"Titre fold"},"base":{"title":null}}]', :r1)::jsonb);
select pg_temp.check(
  (public.byk_push(format('[{"op_id":"a0000000-0000-0000-0000-000000000003","object_id":"0b000000-0000-0000-0000-000000000001","type":"thought","kind":"upsert","base_rev":%s,"patch":{"tags":["x"]},"base":{"tags":null}}]', :r1)::jsonb)->'results'->0->>'status') = 'applied',
  'SYN-05 champs compatibles fusionnés');
select pg_temp.check((select data->>'title' = 'Titre fold' and data->'tags' = '["x"]'::jsonb from public.objects where id='0b000000-0000-0000-0000-000000000001'), 'SYN-05 les deux champs présents');

-- SYN-06 : même champ modifié différemment -> conflit, valeur serveur conservée, aucune perte.
select pg_temp.check(
  (public.byk_push(format('[{"op_id":"a0000000-0000-0000-0000-000000000004","object_id":"0b000000-0000-0000-0000-000000000001","type":"thought","kind":"upsert","base_rev":%s,"patch":{"title":"Titre PC"},"base":{"title":null}}]', :r1)::jsonb)->'results'->0->>'status') = 'conflict',
  'SYN-06 conflit détecté');
select pg_temp.check((select data->>'title' from public.objects where id='0b000000-0000-0000-0000-000000000001') = 'Titre fold', 'SYN-06 pas d''écrasement silencieux');
select pg_temp.check((select fields->'title'->>'local' from public.sync_conflicts where op_id='a0000000-0000-0000-0000-000000000004') = 'Titre PC', 'SYN-06 version locale conservée');

-- SYN-07 : même occurrence validée sur deux appareils (ids différents, même clé métier) -> un seul objet.
select public.byk_push('[{"op_id":"a0000000-0000-0000-0000-000000000005","object_id":"0c000000-0000-0000-0000-000000000001","type":"occurrence","kind":"upsert","base_rev":null,"natural_key":"routine:R1:2026-12-07","patch":{"state":"standard"},"base":{}}]');
select pg_temp.check(
  (public.byk_push('[{"op_id":"a0000000-0000-0000-0000-000000000006","object_id":"0c000000-0000-0000-0000-000000000002","type":"occurrence","kind":"upsert","base_rev":null,"natural_key":"routine:R1:2026-12-07","patch":{"state":"standard"},"base":{}}]')->'results'->0->>'object_id') = '0c000000-0000-0000-0000-000000000001',
  'SYN-07 rattachement à l''occurrence existante');
select pg_temp.check((select count(*) from public.objects where natural_key='routine:R1:2026-12-07') = 1, 'SYN-07 une seule occurrence');
select pg_temp.check(
  (public.byk_push('[{"op_id":"a0000000-0000-0000-0000-000000000007","object_id":"0c000000-0000-0000-0000-000000000003","type":"occurrence","kind":"upsert","base_rev":null,"natural_key":"routine:R1:2026-12-07","patch":{"state":"minimum"},"base":{}}]')->'results'->0->>'status') = 'conflict',
  'SYN-07 validations divergentes -> conflit');

-- SYN-08 : suppression propagée ; modification concurrente -> conflit ; copie ancienne ne réapparaît pas.
select rev as r2 from public.objects where id='0b000000-0000-0000-0000-000000000001' \gset
select public.byk_push(format('[{"op_id":"a0000000-0000-0000-0000-000000000008","object_id":"0b000000-0000-0000-0000-000000000001","type":"thought","kind":"delete","base_rev":%s,"patch":{},"base":{}}]', :r2)::jsonb);
select pg_temp.check((select deleted from public.objects where id='0b000000-0000-0000-0000-000000000001'), 'SYN-08 marqueur de suppression');
select pg_temp.check(
  (public.byk_push(format('[{"op_id":"a0000000-0000-0000-0000-000000000009","object_id":"0b000000-0000-0000-0000-000000000001","type":"thought","kind":"upsert","base_rev":%s,"patch":{"text":"vieille copie"},"base":{}}]', :r1)::jsonb)->'results'->0->>'conflict_kind') = 'deleted_remotely',
  'SYN-08 pas de réapparition, conflit explicite');

-- Suppression d'un objet modifié ailleurs depuis la lecture -> conflit.
select public.byk_push('[{"op_id":"a0000000-0000-0000-0000-00000000000a","object_id":"0b000000-0000-0000-0000-000000000002","type":"thought","kind":"upsert","base_rev":null,"patch":{"text":"v1"},"base":{}}]');
select rev as r3 from public.objects where id='0b000000-0000-0000-0000-000000000002' \gset
select public.byk_push(format('[{"op_id":"a0000000-0000-0000-0000-00000000000b","object_id":"0b000000-0000-0000-0000-000000000002","type":"thought","kind":"upsert","base_rev":%s,"patch":{"text":"v2"},"base":{"text":"v1"}}]', :r3)::jsonb);
select pg_temp.check(
  (public.byk_push(format('[{"op_id":"a0000000-0000-0000-0000-00000000000c","object_id":"0b000000-0000-0000-0000-000000000002","type":"thought","kind":"delete","base_rev":%s,"patch":{},"base":{}}]', :r3)::jsonb)->'results'->0->>'conflict_kind') = 'modified_remotely',
  'SYN-08 suppression vs modification concurrente -> conflit');

-- PULL : curseur croissant
select pg_temp.check((select count(*) from public.byk_pull(0, 500)) >= 3, 'PULL renvoie les objets');
select pg_temp.check((select count(*) from public.byk_pull((select max(rev) from public.objects), 500)) = 0, 'PULL vide après le dernier curseur');

-- Validation serveur
do $$ begin
  perform public.byk_push('[{"op_id":"a0000000-0000-0000-0000-0000000000ff","object_id":"0b000000-0000-0000-0000-0000000000ff","type":"hack","kind":"upsert","patch":{}}]');
  raise exception 'ÉCHEC: type invalide accepté';
exception when others then
  if sqlerrm like 'ÉCHEC%' then raise; end if;
  raise notice 'OK: type invalide refusé (%)', sqlerrm;
end $$;

-- === Isolation : compte B ===
select set_config('request.jwt.claim.sub', :'B', false);
select pg_temp.check((select count(*) from public.objects) = 0, 'Isolation: B ne voit rien de A');
select pg_temp.check((select count(*) from public.byk_pull(0, 500)) = 0, 'Isolation: PULL de B vide');
do $$ begin
  perform public.byk_push('[{"op_id":"b0000000-0000-0000-0000-000000000001","object_id":"0b000000-0000-0000-0000-000000000002","type":"thought","kind":"upsert","base_rev":null,"patch":{"text":"piratage"},"base":{}}]');
  raise exception 'ÉCHEC: B a modifié un objet de A';
exception when others then
  if sqlerrm like 'ÉCHEC%' then raise; end if;
  raise notice 'OK: Isolation: B ne peut pas écrire chez A (%)', sqlerrm;
end $$;
select pg_temp.check((select count(*) from public.sync_conflicts) = 0, 'Isolation: B ne voit pas les conflits de A');

-- Non authentifié
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  perform public.byk_push('[]');
  raise exception 'ÉCHEC: push anonyme accepté';
exception when others then
  if sqlerrm like 'ÉCHEC%' then raise; end if;
  raise notice 'OK: push anonyme refusé';
end $$;

-- === Lot 4 : abonnements push (isolation) ===
set role authenticated;
select set_config('request.jwt.claim.sub', :'A', false);
insert into public.push_subscriptions(endpoint, p256dh, auth) values ('https://push.example/a', 'k', 'a');
select pg_temp.check((select count(*) from public.push_subscriptions) = 1, 'PUSH abonnement créé par A');
select set_config('request.jwt.claim.sub', :'B', false);
select pg_temp.check((select count(*) from public.push_subscriptions) = 0, 'PUSH B ne voit pas les abonnements de A');
do $$ begin
  insert into public.push_subscriptions(owner_id, endpoint, p256dh, auth) values ('11111111-1111-1111-1111-111111111111', 'https://push.example/x', 'k', 'a');
  raise exception 'ÉCHEC: B a créé un abonnement pour A';
exception when insufficient_privilege or check_violation then raise notice 'OK: PUSH B ne peut pas abonner A';
end $$;
do $$ begin
  perform count(*) from public.notification_log;
  raise exception 'ÉCHEC: journal d''envoi lisible par un client';
exception when insufficient_privilege then raise notice 'OK: PUSH journal d''envoi inaccessible au client';
end $$;
do $$ begin
  perform public.byk_push_keys();
  raise exception 'ÉCHEC: clés VAPID lisibles par un client';
exception when insufficient_privilege then raise notice 'OK: PUSH clés serveur inaccessibles au client';
end $$;
-- P1 : nouveaux types autorisés (migration 20261211000001), liste toujours fermée.
do $$ begin
  if not (public.byk_allowed_types() @> array['account','transaction','experiment','hypothesis','board']) then raise exception 'ÉCHEC: types P1 absents'; end if;
  if 'bank_login' = any(public.byk_allowed_types()) then raise exception 'ÉCHEC: liste de types non fermée'; end if;
  raise notice 'OK: P1 types account/transaction/experiment/hypothesis/board autorisés, liste fermée';
end $$;
