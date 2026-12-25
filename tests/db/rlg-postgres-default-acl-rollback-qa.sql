-- ONLY isolated local Rider Local Guide QA DB; rollback-only.
-- Simulates existing-table and postgres-owned future-table least privilege.
\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE obj record;
BEGIN
 IF current_user <> 'postgres' OR current_database() <> 'postgres' THEN
   RAISE EXCEPTION 'QA context rejected';
 END IF;
 IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND c.relname='rlg_acl_probe_rollback_qa') THEN
   RAISE EXCEPTION 'Probe name exists; refusing to modify it';
 END IF;
 FOR obj IN
   SELECT format('%I.%I', n.nspname,c.relname) AS target
   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='public' AND c.relkind IN ('r','p')
 LOOP
   EXECUTE format('REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE %s FROM anon, authenticated',obj.target);
 END LOOP;
END $$;
-- This changes only postgres-owned default ACLs inside the rollback transaction.
-- It deliberately does NOT impersonate or alter supabase_admin.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated;
CREATE TABLE public.rlg_acl_probe_rollback_qa (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid()
);
DO $$
DECLARE violations integer;
BEGIN
 SELECT count(*) INTO violations FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 CROSS JOIN (VALUES ('anon'),('authenticated')) r(role_name)
 WHERE n.nspname='public' AND c.relkind IN ('r','p')
 AND (has_table_privilege(r.role_name,c.oid,'TRUNCATE')
   OR has_table_privilege(r.role_name,c.oid,'REFERENCES')
   OR has_table_privilege(r.role_name,c.oid,'TRIGGER'));
 IF violations <> 0 THEN
   RAISE EXCEPTION 'FAIL: % effective unsafe grants remain',violations;
 END IF;
 RAISE NOTICE 'PASS: current public tables and new postgres-owned probe deny browser-role TRUNCATE/REFERENCES/TRIGGER';
END $$;
ROLLBACK;
\echo 'PASS means rollback-only simulation. Original ACLs/defaults restored and probe removed.'
