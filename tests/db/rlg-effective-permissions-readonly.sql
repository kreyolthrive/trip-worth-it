-- Rider Local Guide: read-only effective permission inventory for isolated local replay.
-- Run only after validating the exact isolated container and loopback binding.
BEGIN READ ONLY;
\pset pager off
\echo '=== Public relation RLS and effective table privileges ==='
SELECT c.relname AS relation, c.relkind, c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS rls_forced,
       role_name,
       has_table_privilege(role_name, c.oid, 'SELECT') AS can_select,
       has_table_privilege(role_name, c.oid, 'INSERT') AS can_insert,
       has_table_privilege(role_name, c.oid, 'UPDATE') AS can_update,
       has_table_privilege(role_name, c.oid, 'DELETE') AS can_delete
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN (VALUES ('anon'),('authenticated')) AS roles(role_name)
WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m')
ORDER BY c.relname, role_name;

\echo '=== Sensitive contact column SELECT rights ==='
SELECT c.relname AS relation, a.attname AS column_name, roles.role_name,
       has_column_privilege(roles.role_name, c.oid, a.attname, 'SELECT') AS can_select
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
JOIN pg_attribute a ON a.attrelid=c.oid
CROSS JOIN (VALUES ('anon'),('authenticated')) roles(role_name)
WHERE n.nspname='public' AND c.relkind IN ('r','p')
 AND a.attnum>0 AND NOT a.attisdropped
 AND (a.attname IN ('email','phone','owner_name','full_name','customer_email','customer_phone','stripe_account_id')
   OR (c.relname ILIKE '%audit%' AND a.attname='metadata'))
ORDER BY c.relname,a.attname,roles.role_name;

\echo '=== Public policies ==='
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_policies WHERE schemaname='public' ORDER BY tablename,policyname;

\echo '=== SECURITY DEFINER functions and effective EXECUTE privileges ==='
SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS signature,
       p.prosecdef AS security_definer,
       EXISTS (SELECT 1
         FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
         WHERE acl.grantee=0 AND acl.privilege_type='EXECUTE') AS public_execute,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
       has_function_privilege('service_role',p.oid,'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public'
ORDER BY p.proname,signature;

\echo '=== Default object privileges involving public schema ==='
SELECT n.nspname AS schema_name, r.rolname AS owner_role, d.defaclobjtype,
       d.defaclacl::text AS default_acl
FROM pg_default_acl d
LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
JOIN pg_roles r ON r.oid=d.defaclrole
WHERE n.nspname='public' OR d.defaclnamespace=0
ORDER BY owner_role,schema_name,defaclobjtype;

\echo '=== Managed roles ==='
SELECT rolname,rolcanlogin,rolbypassrls
FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role') ORDER BY rolname;
ROLLBACK;
