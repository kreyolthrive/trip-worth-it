-- Rider Local Guide: READ-ONLY ownership, privilege provenance and migration preflight.
-- Run ONLY on the isolated Rider Local Guide local QA database.
\pset pager off
\echo '=== DATABASE / CURRENT ROLE ==='
SELECT current_database(), current_user, session_user, version();
\echo '=== PUBLIC TABLE OWNERS AND EFFECTIVE DANGEROUS GRANTS ==='
SELECT c.relname, pg_get_userbyid(c.relowner) AS owner,
  c.relacl::text AS explicit_acl,
  has_table_privilege('anon',c.oid,'TRUNCATE') AS anon_truncate,
  has_table_privilege('authenticated',c.oid,'TRUNCATE') AS authenticated_truncate
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p')
ORDER BY c.relname;
\echo '=== DEFAULT PRIVILEGE OWNERS AND CURRENT SESSION ROLE MEMBERSHIP ==='
SELECT pg_get_userbyid(d.defaclrole) AS object_creator,
  COALESCE(n.nspname,'(global)') AS schema_name, d.defaclobjtype,
  d.defaclacl::text AS default_acl,
  pg_has_role(current_user,d.defaclrole,'MEMBER') AS current_user_is_member
FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
WHERE n.nspname='public' OR d.defaclnamespace=0
ORDER BY object_creator,schema_name,d.defaclobjtype;
\echo '=== EXPLICIT ACL ENTRIES THAT CONFER DANGEROUS PRIVILEGES ==='
SELECT c.relname AS table_name, pg_get_userbyid(c.relowner) AS owner,
  acl.grantee::regrole::text AS grantee, acl.privilege_type, acl.is_grantable
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) acl
WHERE n.nspname='public' AND c.relkind IN ('r','p')
  AND acl.privilege_type IN ('TRUNCATE','REFERENCES','TRIGGER')
ORDER BY table_name,grantee,acl.privilege_type;
\echo '=== SESSION ROLLS BACK WITHOUT MODIFICATIONS ==='
