-- Durcissement : search_path figé (recommandation de l'analyseur Supabase).
alter function public.byk_allowed_types() set search_path = '';
