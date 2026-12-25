-- Rider Local Guide local historical replay: ownership and privilege provenance.
-- Read-only catalog query. NOT a remediation migration.
\set ON_ERROR_STOP on
\pset pager off
BEGIN READ ONLY;
\echo '=== Actual owners, RLS, and raw ACLs for ten protected relations ==='
WITH protected(name) AS (
 VALUES ('business_intake_leads'),('driver_earnings'),('drivers'),
 ('rlg_commission_ledger'),('rlg_driver_accounts'),
 ('rlg_driver_reward_ledger'),('rlg_merchant_accounts'),
 ('rlg_payout_batches'),('rlg_payout_items'),('rlg_transactions')
)
SELECT t.name, r.rolname AS owner, c.relrowsecurity AS rls_enabled,
       c.relacl::text AS raw_acl
FROM protected t
JOIN pg_class c ON c.oid=to_regclass(format('public.%I',t.name))
JOIN pg_roles r ON r.oid=c.relowner
ORDER BY t.name;
\echo '=== Direct grants to PUBLIC/anon/authenticated and their object owners ==='
WITH protected(name) AS (
 VALUES ('business_intake_leads'),('driver_earnings'),('drivers'),
 ('rlg_commission_ledger'),('rlg_driver_accounts'),
 ('rlg_driver_reward_ledger'),('rlg_merchant_accounts'),
 ('rlg_payout_batches'),('rlg_payout_items'),('rlg_transactions')
)
SELECT t.name, COALESCE(grantee.rolname,'PUBLIC') AS grantee,
       a.privilege_type,
       a.is_grantable,
       grantor.rolname AS grantor
FROM protected t
JOIN pg_class c ON c.oid=to_regclass(format('public.%I',t.name))
CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) a
LEFT JOIN pg_roles grantee ON grantee.oid=a.grantee
LEFT JOIN pg_roles grantor ON grantor.oid=a.grantor
WHERE a.grantee=0 OR grantee.rolname IN ('anon','authenticated')
ORDER BY t.name,grantee,a.privilege_type;
\echo '=== Role memberships: potential indirect effective rights ==='
SELECT member.rolname AS member_role,
       granted.rolname AS granted_role,
       membership.inherit_option, membership.set_option
FROM pg_auth_members membership
JOIN pg_roles member ON member.oid=membership.member
JOIN pg_roles granted ON granted.oid=membership.roleid
WHERE member.rolname IN ('anon','authenticated','service_role')
ORDER BY member_role,granted_role;
\echo '=== Existing public-schema and global default privileges ==='
SELECT owner.rolname AS defining_role,
       COALESCE(n.nspname,'<global>') AS scope, d.defaclobjtype::text AS object_type,
       COALESCE(grantee.rolname,'PUBLIC') AS grantee,
       string_agg(a.privilege_type,', ' ORDER BY a.privilege_type) AS privileges
FROM pg_default_acl d
JOIN pg_roles owner ON owner.oid=d.defaclrole
LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
CROSS JOIN LATERAL aclexplode(d.defaclacl) a
LEFT JOIN pg_roles grantee ON grantee.oid=a.grantee
WHERE n.nspname='public' OR d.defaclnamespace=0
GROUP BY owner.rolname,n.nspname,d.defaclobjtype,grantee.rolname
ORDER BY defining_role,scope,object_type,grantee;
ROLLBACK;
