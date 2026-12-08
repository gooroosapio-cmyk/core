-- Lot 4 — accès serveur aux clés VAPID et au secret de l'ordonnanceur (rôle service uniquement),
-- puis planification toutes les 15 minutes. Les parties propres à Supabase (Vault, pg_cron, pg_net)
-- sont ignorées si ces extensions n'existent pas (base de test locale).

create or replace function public.byk_push_keys() returns table(public_key text, private_key text)
language sql security definer set search_path = '' as $$ select public_key, private_key from byk_private.push_keys where id = 1 $$;
create or replace function public.byk_push_keys_init(p_public text, p_private text) returns void
language sql security definer set search_path = '' as $$
  insert into byk_private.push_keys(id, public_key, private_key) values (1, p_public, p_private) on conflict (id) do nothing
$$;
create or replace function public.byk_cron_secret() returns text
language plpgsql security definer set search_path = '' as $$
begin
  return (select decrypted_secret from vault.decrypted_secrets where name = 'byk_cron_secret' limit 1);
end $$;
revoke all on function public.byk_push_keys() from public, anon, authenticated;
revoke all on function public.byk_push_keys_init(text, text) from public, anon, authenticated;
revoke all on function public.byk_cron_secret() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.byk_push_keys() to service_role;
    grant execute on function public.byk_push_keys_init(text, text) to service_role;
    grant execute on function public.byk_cron_secret() to service_role;
    grant select, insert, update, delete on public.notification_log to service_role;
    grant select, update, delete on public.push_subscriptions to service_role;
  end if;
end $$;

do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net')
     and exists (select 1 from pg_namespace where nspname = 'vault') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net with schema extensions;
    if not exists (select 1 from vault.secrets where name = 'byk_cron_secret') then
      perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'byk_cron_secret', 'Secret partagé ordonnanceur → fonction byk-notify');
    end if;
    perform cron.unschedule(jobid) from cron.job where jobname = 'byk-notify';
    perform cron.schedule('byk-notify', '*/15 * * * *', $job$
      select net.http_post(
        url := 'https://jupdwgskmfpgrffbhctt.supabase.co/functions/v1/byk-notify',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', public.byk_cron_secret()),
        body := '{"source":"cron"}'::jsonb,
        timeout_milliseconds := 20000)
    $job$);
  end if;
end $$;
