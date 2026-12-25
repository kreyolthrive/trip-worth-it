-- RLG: transactional rehearsal of public-schema future TABLE default ACLs.
-- NOT a migration. Run only in the verified isolated historical Supabase DB.
-- Only postgres-owned defaults are rehearsed from a postgres session.\n-- supabase_admin-owned defaults require separate authorized review.\n-- Restores state by explicit ROLLBACK; does not create or drop any persistent object.
\set ON_ERROR_STOP on
\pset pager off
BEGIN;
SET LOCAL statement_timeout='20s';
SET LOCAL lock_timeout='3s';
\echo '=== Preflight role/default privileges ==='
DO $$
DECLARE n integer;
BEGIN
 IF current_database() <> 'postgres' OR current_user <> 'postgres'
 OR session_user <> 'postgres' THEN
   RAISE EXCEPTION 'BLOCKED: unexpected database or role';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon')
 OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated')
 OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role')
 OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='supabase_admin') THEN
   RAISE EXCEPTION 'BLOCKED: required managed roles missing';
 END IF;
 SELECT count(*) INTO n
 FROM pg_default_acl d JOIN pg_roles r ON r.oid=d.defaclrole
 JOIN pg_namespace ns ON ns.oid=d.defaclnamespace
 WHERE ns.nspname='public' AND d.defaclobjtype='r'
 AND r.rolname IN ('postgres','supabase_admin');
 IF n <> 2 THEN
   RAISE EXCEPTION 'BLOCKED: expected 2 per-schema table default ACL entries, got %', n;
 END IF;
 IF EXISTS (
  SELECT 1 FROM pg_default_acl d
  JOIN pg_roles r ON r.oid=d.defaclrole
  WHERE d.defaclnamespace=0 AND d.defaclobjtype='r'
    AND r.rolname IN ('postgres','supabase_admin')
    AND EXISTS (
      SELECT 1 FROM aclexplode(d.defaclacl) acl
      JOIN pg_roles recipient ON recipient.oid=acl.grantee
      WHERE recipient.rolname IN ('anon','authenticated')
    )
 ) THEN
   RAISE EXCEPTION 'BLOCKED: global table grants exist; schema-local REVOKE cannot override them';
 END IF;
END
$$;

CREATE TEMP TABLE rlg_default_acl_before ON COMMIT DROP AS
SELECT r.rolname AS owner, coalesce(grantee.rolname,'PUBLIC') AS grantee,
       acl.privilege_type, acl.is_grantable
FROM pg_default_acl d JOIN pg_roles r ON r.oid=d.defaclrole
JOIN pg_namespace ns ON ns.oid=d.defaclnamespace
CROSS JOIN LATERAL aclexplode(d.defaclacl) acl
LEFT JOIN pg_roles grantee ON grantee.oid=acl.grantee
WHERE ns.nspname='public' AND d.defaclobjtype='r'
AND r.rolname IN ('postgres','supabase_admin');

\echo '=== Rehearse postgres-owned default table grants ONLY ==='
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;

DO $$
DECLARE unexpected text;
BEGIN
 SELECT string_agg(r.rolname||':'||recipient.rolname||':'||acl.privilege_type, ',')
 INTO unexpected
 FROM pg_default_acl d JOIN pg_roles r ON r.oid=d.defaclrole
 JOIN pg_namespace ns ON ns.oid=d.defaclnamespace
 CROSS JOIN LATERAL aclexplode(d.defaclacl) acl
 JOIN pg_roles recipient ON recipient.oid=acl.grantee
 WHERE ns.nspname='public' AND d.defaclobjtype='r'
 AND r.rolname = 'postgres'
 AND recipient.rolname IN ('anon','authenticated');
 IF unexpected IS NOT NULL THEN
  RAISE EXCEPTION 'FAIL: future untrusted grants remain: %', unexpected;
 END IF;
 IF EXISTS (
   (SELECT owner,grantee,privilege_type,is_grantable
    FROM pg_temp.rlg_default_acl_before
    WHERE grantee IN ('service_role','postgres','supabase_admin'))
   EXCEPT
   (SELECT r.rolname,coalesce(recipient.rolname,'PUBLIC'),
           acl.privilege_type,acl.is_grantable
    FROM pg_default_acl d JOIN pg_roles r ON r.oid=d.defaclrole
    JOIN pg_namespace ns ON ns.oid=d.defaclnamespace
    CROSS JOIN LATERAL aclexplode(d.defaclacl) acl
    LEFT JOIN pg_roles recipient ON recipient.oid=acl.grantee
    WHERE ns.nspname='public' AND d.defaclobjtype='r'
    AND r.rolname IN ('postgres','supabase_admin')
    AND coalesce(recipient.rolname,'PUBLIC') IN ('service_role','postgres','supabase_admin'))
 ) THEN
  RAISE EXCEPTION 'FAIL: privileged future grants were removed';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM pg_temp.rlg_default_acl_before
   WHERE owner='supabase_admin' AND grantee IN ('anon','authenticated')
 ) THEN
   RAISE EXCEPTION 'STOP: expected supabase_admin grants missing from baseline';
 END IF;
 RAISE NOTICE 'PASS (PARTIAL): postgres-owned future table grants narrowed; service-role ACLs preserved. supabase_admin defaults remain UNCHANGED and BLOCK release.';
END
$$;

\echo '=== ROLLBACK transaction-scoped default ACL changes ==='
ROLLBACK;
\echo '=== Completed rehearsal; database defaults unchanged ==='
