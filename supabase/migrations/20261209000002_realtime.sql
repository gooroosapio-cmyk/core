-- Compléments : temps réel. La table `objects` est publiée pour Supabase Realtime ;
-- la RLS existante (owner_id = auth.uid()) limite chaque compte à ses propres lignes.
-- Le client n'utilise ces messages que comme signal pour lancer un PULL.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'objects') then
    alter publication supabase_realtime add table public.objects;
  end if;
end $$;
