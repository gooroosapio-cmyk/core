-- 3.18 : projets et carnet de personnes. Ajoute 'b3_projects' et 'b3_people' à la liste fermée des types ; rien n'est retiré.
create or replace function public.byk_allowed_types()
 returns text[]
 language sql
 immutable
 set search_path to ''
as $function$
  select array[
    'thought','knowledge','source','question','review','skill',
    'vision','goal','project','milestone','action','mission',
    'decision','routine','occurrence','session','review_log',
    'measure','variable','relation','proof','setting','profile_entry',
    'principle','journal','core_exchange','attachment','notification_pref',
    'cycle','collection',
    'account','transaction','experiment','hypothesis','board',
    'b3_tasks','b3_lists','b3_groups','b3_days','b3_arbitrations','b3_notes','b3_settings',
    'b3_files','b3_knowledge','b3_reviews','b3_goals','b3_measures','b3_resources',
    'b3_habits','b3_trackLogs','b3_journals','b3_entries','b3_vision','b3_metrics',
    'b3_finAccounts','b3_finBalances','b3_finPoints','b3_finItems','b3_debtors','b3_finMoves',
    'b3_questions',
    'b3_vault','b3_vaultFiles',
    'b3_projects','b3_people'
  ]::text[]
$function$;
