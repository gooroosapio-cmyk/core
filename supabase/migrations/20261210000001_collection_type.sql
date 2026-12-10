-- Compléments restants : type d'objet `collection` (O04, collections transversales CORTEX).
-- Ajout à la liste fermée des types ; aucune donnée existante n'est modifiée.
create or replace function public.byk_allowed_types() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    'thought','knowledge','source','question','review','skill',
    'vision','goal','project','milestone','action','mission',
    'decision','routine','occurrence','session','review_log',
    'measure','variable','relation','proof','setting','profile_entry',
    'principle','journal','core_exchange','attachment','notification_pref',
    'cycle','collection'
  ]::text[]
$$;
