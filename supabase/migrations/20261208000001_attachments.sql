-- Lot 5 — pièces jointes : stockage privé, un dossier par compte (attachments/<auth.uid()>/<id>).
-- Les métadonnées sont des objets `attachment` synchronisés ; seul le fichier vit dans Storage.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') and exists (select 1 from pg_tables where schemaname = 'storage' and tablename = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('attachments', 'attachments', false, 10485760)
    on conflict (id) do update set public = false, file_size_limit = 10485760;

    drop policy if exists byk_att_select on storage.objects;
    drop policy if exists byk_att_insert on storage.objects;
    drop policy if exists byk_att_update on storage.objects;
    drop policy if exists byk_att_delete on storage.objects;
    create policy byk_att_select on storage.objects for select to authenticated
      using (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);
    create policy byk_att_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);
    create policy byk_att_update on storage.objects for update to authenticated
      using (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text)
      with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);
    create policy byk_att_delete on storage.objects for delete to authenticated
      using (bucket_id = 'attachments' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;
