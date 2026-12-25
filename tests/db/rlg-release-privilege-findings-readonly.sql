-- Read-only fail-closed privilege gate for an isolated local Supabase migration replay.
-- Diagnostics are based on effective ACLs, NOT on actual data exposure. RLS
-- may deny all rows today while broad object grants remain a release blocker.
BEGIN READ ONLY;
\pset pager off
\echo '=== FAIL-CLOSED RELEASE GATE: all rows below must be reviewed ==='
WITH sensitive_tables(name) AS (
 VALUES
 ('business_intake_leads'),('drivers'),('driver_earnings'),
 ('rlg_merchant_accounts'),('rlg_driver_accounts'),('rlg_transactions'),
 ('rlg_commission_ledger'),('rlg_driver_reward_ledger'),
 ('rlg_payout_batches'),('rlg_payout_items'),('rlg_referrals'),
 ('rlg_businesses')
),
sensitive_columns(name,column_name) AS (
 VALUES
 ('business_intake_leads','owner_name'),
 ('business_intake_leads','email'),
 ('business_intake_leads','phone'),
 ('drivers','email'),('drivers','phone'),('drivers','full_name'),
 ('rlg_merchant_accounts','stripe_account_id'),
 ('rlg_driver_accounts','stripe_account_id')
),
roles(role_name) AS (VALUES ('anon'),('authenticated')),
rls_missing AS (
 SELECT 'RLS_DISABLED'::text AS issue,
        c.relname::text AS object_name, 'public'::text AS principal
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('r','p')
   AND NOT c.relrowsecurity
),
table_privileges AS (
 SELECT 'BROAD_SENSITIVE_TABLE_GRANT'::text AS issue,
        c.relname::text AS object_name, roles.role_name::text AS principal
 FROM sensitive_tables t
 JOIN pg_class c ON c.oid=to_regclass(format('%I.%I','public',t.name))
 CROSS JOIN roles
 WHERE has_table_privilege(roles.role_name,c.oid,'SELECT')
    OR has_table_privilege(roles.role_name,c.oid,'INSERT')
    OR has_table_privilege(roles.role_name,c.oid,'UPDATE')
    OR has_table_privilege(roles.role_name,c.oid,'DELETE')
),
column_privileges AS (
 SELECT 'SENSITIVE_COLUMN_GRANT'::text AS issue,
        (cols.name||'.'||cols.column_name)::text AS object_name,
        roles.role_name::text AS principal
 FROM sensitive_columns cols
 JOIN pg_class c ON c.oid=to_regclass(format('%I.%I','public',cols.name))
 JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname=cols.column_name
 CROSS JOIN roles
 WHERE has_column_privilege(roles.role_name,c.oid,a.attname,'SELECT')
),
function_privileges AS (
 SELECT 'PUBLIC_FUNCTION_EXECUTE'::text AS issue,
        (p.proname||'('||pg_get_function_identity_arguments(p.oid)||')')::text AS object_name,
        'PUBLIC'::text AS principal
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND EXISTS (
   SELECT 1 FROM aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) acl
   WHERE acl.grantee=0 AND acl.privilege_type='EXECUTE'
 )
),
default_privileges AS (
 SELECT 'BROAD_DEFAULT_GRANT'::text AS issue,
        (coalesce(n.nspname,'<global>')||':'||d.defaclobjtype::text||':'||owner.rolname
          ||' [privileges: '||string_agg(DISTINCT a.privilege_type, ', ' ORDER BY a.privilege_type)||']')::text AS object_name,
        grantee.rolname::text AS principal
 FROM pg_default_acl d JOIN pg_roles owner ON owner.oid=d.defaclrole
 LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
 CROSS JOIN LATERAL aclexplode(d.defaclacl) a
 JOIN pg_roles grantee ON grantee.oid=a.grantee
 WHERE (n.nspname='public' OR d.defaclnamespace=0)
   AND grantee.rolname IN ('anon','authenticated')
 GROUP BY n.nspname,d.defaclobjtype,owner.rolname,grantee.rolname
),
findings AS (
 SELECT * FROM rls_missing UNION ALL
 SELECT * FROM table_privileges UNION ALL
 SELECT * FROM column_privileges UNION ALL
 SELECT * FROM function_privileges UNION ALL
 SELECT * FROM default_privileges
)
SELECT issue,object_name,principal FROM findings
ORDER BY issue,object_name,principal;
\echo '=== This inventory is NOT an authorization test. Release remains NO-GO. ==='
ROLLBACK;
