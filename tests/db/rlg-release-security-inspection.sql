-- READ-ONLY RELEASE SECURITY INSPECTION.
-- Run ONLY against a verified disposable or isolated LOCAL Rider Local Guide DB.
-- No changes to privileges or schema are performed by this script.
\pset pager off

\echo '=== PUBLIC TABLES WITHOUT RLS ==='
SELECT n.nspname AS schema_name, c.relname AS table_name
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity
ORDER BY c.relname;

\echo '=== ANON/AUTHENTICATED TABLE PRIVILEGES ==='
SELECT c.relname AS object_name, c.relkind AS kind,
       r.role_name,
       has_table_privilege(r.role_name,c.oid,'SELECT') AS can_select,
       has_table_privilege(r.role_name,c.oid,'INSERT') AS can_insert,
       has_table_privilege(r.role_name,c.oid,'UPDATE') AS can_update,
       has_table_privilege(r.role_name,c.oid,'DELETE') AS can_delete
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN (VALUES ('anon'),('authenticated')) AS r(role_name)
WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m')
ORDER BY c.relname,r.role_name;

\echo '=== VIEW SECURITY INVOKER STATUS ==='
SELECT c.relname AS view_name,
       COALESCE('security_invoker=true'=ANY(c.reloptions),false) AS security_invoker,
       has_table_privilege('anon',c.oid,'SELECT') AS anon_select,
       has_table_privilege('authenticated',c.oid,'SELECT') AS authenticated_select
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind='v'
ORDER BY c.relname;

\echo '=== PUBLIC SECURITY DEFINER FUNCTION EXECUTE ACCESS ==='
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS arguments,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_can_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_can_execute,
       p.proconfig AS settings
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.prosecdef
ORDER BY p.proname;

\echo '=== BUSINESS VERIFICATION VIEW / TRIGGER ==='
SELECT pg_get_viewdef('public.rlg_public_verified_businesses'::regclass,true) AS publication_view;
SELECT tg.tgname AS trigger_name,
       p.proname AS function_name
FROM pg_trigger tg
JOIN pg_class c ON c.oid=tg.tgrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
JOIN pg_proc p ON p.oid=tg.tgfoid
WHERE n.nspname='public' AND c.relname='rlg_placement_events'
  AND NOT tg.tgisinternal ORDER BY tg.tgname;

\echo '=== SECURITY INSPECTION COMPLETE; HUMAN REVIEW REQUIRED ==='
