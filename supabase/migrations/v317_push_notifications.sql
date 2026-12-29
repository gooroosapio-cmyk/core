-- 3.17 : notifications application fermée. Réutilise byk_private.push_keys, push_subscriptions et notification_log.

-- L'adresse d'envoi vient du navigateur : seuls les services de notification connus sont acceptés
-- (sinon la fonction serveur pourrait être dirigée vers n'importe quelle adresse).
alter table public.push_subscriptions add constraint push_endpoint_host check (
  length(endpoint) <= 1000 and endpoint ~ '^https://((fcm|android)\.googleapis\.com|jmt17\.google\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/');
alter table public.push_subscriptions add constraint push_key_size check (length(p256dh) <= 200 and length(auth) <= 100 and length(coalesce(user_agent, '')) <= 300);

-- Inscription de l'appareil au compte connecté. Un appareil qui change de compte quitte l'ancien ; dix appareils au plus.
create or replace function public.byk_push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_agent text default null)
returns void language plpgsql security definer set search_path to '' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'not_authenticated' using errcode = '28000'; end if;
  if not byk_private.mfa_ok() then raise exception 'mfa_required'; end if;
  insert into public.push_subscriptions as s (owner_id, endpoint, p256dh, auth, user_agent)
  values (u, p_endpoint, p_p256dh, p_auth, left(p_agent, 300))
  on conflict (endpoint) do update set owner_id = u, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, failures = 0,
    created_at = case when s.owner_id = u then s.created_at else now() end;
  delete from public.push_subscriptions where owner_id = u and id not in (
    select id from public.push_subscriptions where owner_id = u order by (endpoint = p_endpoint) desc, coalesce(last_ok_at, created_at) desc limit 10);
end $$;
revoke all on function public.byk_push_subscribe(text, text, text, text) from public, anon;
grant execute on function public.byk_push_subscribe(text, text, text, text) to authenticated;
-- L'inscription ne passe plus que par cette fonction.
drop policy if exists push_sub_insert on public.push_subscriptions;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;

-- Données strictement utiles aux notifications d'un compte (jamais les finances, le Coffre, les notes ni les journaux). Serveur seulement.
create or replace function public.byk_push_data(p_owner uuid) returns jsonb language sql stable security definer set search_path to '' as $$
  with o as (select type, data from public.objects where owner_id = p_owner and not deleted
      and type in ('b3_settings', 'b3_tasks', 'b3_days', 'b3_arbitrations', 'b3_knowledge')),
  d as (select data from o where type = 'b3_days' and data->>'date' >= to_char(now() - interval '9 days', 'YYYY-MM-DD') and data->>'date' <= to_char(now() + interval '1 day', 'YYYY-MM-DD'))
  select jsonb_build_object(
    'settings', (select data from o where type = 'b3_settings' limit 1),
    'days', (select coalesce(jsonb_agg(data), '[]') from d),
    'closed', (select coalesce(jsonb_agg(data->>'date'), '[]') from o where type = 'b3_arbitrations' and data->>'date' >= to_char(now() - interval '9 days', 'YYYY-MM-DD')),
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object('id', data->'id', 'title', data->'title', 'status', data->'status', 'important', data->'important',
        'dueDate', data->'dueDate', 'reminderAt', data->'reminderAt')), '[]')
      from o where type = 'b3_tasks' and data->>'status' = 'todo' and data->>'deletedAt' is null
        and (data->>'dueDate' <= to_char(now() + interval '1 day', 'YYYY-MM-DD') or data->>'reminderAt' <= to_char(now() + interval '1 day', 'YYYY-MM-DD')
          or data->>'id' in (select data->>'taskId' from d))),
    'knowledge', (select coalesce(jsonb_agg(jsonb_build_object('id', data->'id', 'archived', false, 'review', data->'review')), '[]')
      from o where type = 'b3_knowledge' and coalesce(data->>'archived', 'false') = 'false' and data->'review'->>'enabled' = 'true'
        and data->'review'->>'next' <= to_char(now() + interval '1 day', 'YYYY-MM-DD')))
$$;
revoke all on function public.byk_push_data(uuid) from public, anon, authenticated;
grant execute on function public.byk_push_data(uuid) to service_role;

-- Chaque minute (au lieu de 15) pour des rappels à l'heure, et seulement si un appareil est inscrit.
select cron.schedule('byk-notify', '* * * * *', $cron$
  select net.http_post(
    url := 'https://jupdwgskmfpgrffbhctt.supabase.co/functions/v1/byk-notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', public.byk_cron_secret()),
    body := '{"source":"cron"}'::jsonb, timeout_milliseconds := 20000)
  where exists (select 1 from public.push_subscriptions)
$cron$);
-- Ménage quotidien : journal des envois (60 jours) et traces de cette tâche (3 jours).
select cron.schedule('byk-nettoyage', '17 3 * * *', $cron$
  delete from public.notification_log where sent_at < now() - interval '60 days';
  delete from cron.job_run_details where start_time < now() - interval '3 days' and jobid in (select jobid from cron.job where jobname in ('byk-notify', 'byk-nettoyage'));
$cron$);
