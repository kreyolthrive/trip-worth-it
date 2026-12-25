-- RELEASE SECURITY PHASE 2: READ-ONLY RLS AND EFFECTIVE-GRANT AUDIT.
-- Run ONLY on isolated local RLG QA Postgres.
\pset pager off
\echo '=== CURRENT POLICIES IN PUBLIC SCHEMA ==='
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname;

\echo '=== EFFECTIVE TABLE GRANTS, INCLUDING LESS COMMON PRIVILEGES ==='
SELECT c.relname, r.role_name,
       has_table_privilege(r.role_name,c.oid,'TRUNCATE') AS can_truncate,
       has_table_privilege(r.role_name,c.oid,'REFERENCES') AS can_reference,
       has_table_privilege(r.role_name,c.oid,'TRIGGER') AS can_trigger
FROM pg_class c
JOIN pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN (VALUES ('anon'),('authenticated')) AS r(role_name)
WHERE n.nspname='public' AND c.relkind IN ('r','p')
ORDER BY c.relname,r.role_name;

\echo '=== ROLE INHERITANCE / BYPASSRLS ==='
SELECT rolname, rolsuper, rolbypassrls, rolinherit
FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role','postgres')
ORDER BY rolname;

\echo '=== DEFAULT ACL GRANTS ==='
SELECT pg_get_userbyid(d.defaclrole) AS owner, COALESCE(n.nspname,'(global)') AS schema,
       d.defaclobjtype, d.defaclacl::text
FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
WHERE n.nspname='public' OR d.defaclnamespace=0 ORDER BY owner,schema,d.defaclobjtype;

\echo '=== SCHEMA AND SEQUENCE ACCESS ==='
SELECT r.role_name, has_schema_privilege(r.role_name,'public','USAGE') AS public_usage,
       has_schema_privilege(r.role_name,'public','CREATE') AS public_create
FROM (VALUES ('anon'),('authenticated')) AS r(role_name);
SELECT c.relname, r.role_name,
       has_sequence_privilege(r.role_name,c.oid,'USAGE') AS can_use,
       has_sequence_privilege(r.role_name,c.oid,'SELECT') AS can_select,
       has_sequence_privilege(r.role_name,c.oid,'UPDATE') AS can_update
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN (VALUES ('anon'),('authenticated')) AS r(role_name)
WHERE n.nspname='public' AND c.relkind='S'
ORDER BY c.relname,r.role_name;

\echo '=== ANY OTHER BROWSER-EXECUTABLE PUBLIC FUNCTIONS ==='
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS arguments,
       p.prosecdef AS security_definer,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public'
 AND (has_function_privilege('anon',p.oid,'EXECUTE')
   OR has_function_privilege('authenticated',p.oid,'EXECUTE'))
ORDER BY p.proname;

\echo '=== EFFECTIVE ROW SECURITY PER BROWSER ROLE ==='
BEGIN;
SET LOCAL ROLE anon;
SELECT current_user,
       row_security_active('public.rlg_businesses'::regclass) AS businesses_rls,
       row_security_active('public.rlg_commission_ledger'::regclass) AS commission_rls,
       row_security_active('public.rlg_driver_reward_ledger'::regclass) AS rewards_rls,
       row_security_active('public.rlg_transactions'::regclass) AS transactions_rls,
       row_security_active('public.rlg_payout_items'::regclass) AS payouts_rls;
ROLLBACK;
BEGIN;
SET LOCAL ROLE authenticated;
SELECT current_user,
       row_security_active('public.rlg_businesses'::regclass) AS businesses_rls,
       row_security_active('public.rlg_commission_ledger'::regclass) AS commission_rls,
       row_security_active('public.rlg_driver_reward_ledger'::regclass) AS rewards_rls,
       row_security_active('public.rlg_transactions'::regclass) AS transactions_rls,
       row_security_active('public.rlg_payout_items'::regclass) AS payouts_rls;
ROLLBACK;

\echo '=== READ-ONLY AUDIT FINISHED ==='
