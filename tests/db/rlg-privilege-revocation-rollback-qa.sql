-- Rider Local Guide local QA ONLY. Rollback-only least privilege simulation.
-- Intentionally DOES NOT commit a change to the database.
-- Never run on hosted environments. Isolated local Postgres only.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE obj record;
BEGIN
 FOR obj IN
   SELECT format('%I.%I', n.nspname,c.relname) AS fq_name
   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND c.relkind IN ('r','p')
 LOOP
   EXECUTE format('REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE %s FROM anon, authenticated',obj.fq_name);
 END LOOP;
END $$;
DO $$
DECLARE violations integer;
BEGIN
 SELECT count(*) INTO violations
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 CROSS JOIN (VALUES ('anon'),('authenticated')) AS roles(role_name)
 WHERE n.nspname='public' AND c.relkind IN ('r','p')
 AND (has_table_privilege(roles.role_name,c.oid,'TRUNCATE') OR
      has_table_privilege(roles.role_name,c.oid,'REFERENCES') OR
      has_table_privilege(roles.role_name,c.oid,'TRIGGER'));
 IF violations<>0 THEN
   RAISE EXCEPTION 'FAIL: % effective browser-role non-RLS privileges remain (check PUBLIC grants and role inheritance)',violations;
 END IF;
 RAISE NOTICE 'PASS: simulated revocation blocks TRUNCATE, REFERENCES and TRIGGER on existing public tables';
END $$;
ROLLBACK;
\echo 'PASS means simulation only: all original grants restored by ROLLBACK'
