-- Rider Local Guide: TRANSACTIONAL REHEARSAL ONLY -- NOT A MIGRATION.
-- Local isolated historical database ONLY. The session must finish with ROLLBACK.
-- No financial transactions, charges or TRUNCATE operations are performed.
\set ON_ERROR_STOP on
\pset pager off

BEGIN;
SET LOCAL statement_timeout='20s';
SET LOCAL lock_timeout='3s';

\echo '=== Validate local database/schema/roles before any ACL changes ==='
DO $$
DECLARE missing_tables text;
BEGIN
 IF current_database() <> 'postgres' OR current_user <> 'postgres'
    OR session_user <> 'postgres' THEN
   RAISE EXCEPTION 'BLOCKED: unexpected database/connection role';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon' AND NOT rolbypassrls)
 OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated' AND NOT rolbypassrls)
 OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role' AND rolbypassrls) THEN
   RAISE EXCEPTION 'BLOCKED: expected Supabase roles missing';
 END IF;
 WITH expected(name) AS (
  VALUES ('business_intake_leads'),('driver_earnings'),('drivers'),
    ('rlg_commission_ledger'),('rlg_driver_accounts'),
    ('rlg_driver_reward_ledger'),('rlg_merchant_accounts'),
    ('rlg_payout_batches'),('rlg_payout_items'),('rlg_transactions')
 )
 SELECT string_agg(name,', ' ORDER BY name) INTO missing_tables FROM expected
 WHERE to_regclass(format('public.%I',name)) IS NULL;
 IF missing_tables IS NOT NULL THEN
   RAISE EXCEPTION 'BLOCKED: missing tables %',missing_tables;
 END IF;
 IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public') THEN
   RAISE EXCEPTION 'BLOCKED: this historical replay rehearsal requires no public policies';
 END IF;
END
$$;

\echo '=== Snapshot service_role effective privileges before REVOKE ==='
CREATE TEMP TABLE rlg_acl_rehearsal_baseline ON COMMIT DROP AS
WITH protected(name) AS (
 VALUES ('business_intake_leads'),('driver_earnings'),('drivers'),
    ('rlg_commission_ledger'),('rlg_driver_accounts'),
    ('rlg_driver_reward_ledger'),('rlg_merchant_accounts'),
    ('rlg_payout_batches'),('rlg_payout_items'),('rlg_transactions')
),
privileges(privilege) AS (
 VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),
        ('TRUNCATE'),('TRIGGER'),('REFERENCES')
)
SELECT protected.name, privileges.privilege,
       has_table_privilege('service_role',format('public.%I',protected.name),privileges.privilege) AS allowed
FROM protected CROSS JOIN privileges;

\echo '=== Rehearse removing ALL privileges only on 10 server-only sensitive tables ==='
REVOKE ALL ON TABLE
 public.business_intake_leads,
 public.driver_earnings,
 public.drivers,
 public.rlg_commission_ledger,
 public.rlg_driver_accounts,
 public.rlg_driver_reward_ledger,
 public.rlg_merchant_accounts,
 public.rlg_payout_batches,
 public.rlg_payout_items,
 public.rlg_transactions
FROM PUBLIC, anon, authenticated;

\echo '=== Fail if any untrusted role retains a sensitive table privilege ==='
DO $$
DECLARE problem text;
BEGIN
 WITH roles(role_name) AS (VALUES ('anon'),('authenticated')),
 privileges(privilege) AS (
  VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),
         ('TRUNCATE'),('TRIGGER'),('REFERENCES')
 ),
 findings AS (
  SELECT baseline.name, roles.role_name, privileges.privilege
  FROM (SELECT DISTINCT name FROM pg_temp.rlg_acl_rehearsal_baseline) baseline
  CROSS JOIN roles CROSS JOIN privileges
  WHERE has_table_privilege(roles.role_name,
     format('public.%I',baseline.name),privileges.privilege)
 )
 SELECT string_agg(format('%s:%s:%s',name,role_name,privilege),', ' ORDER BY name,role_name,privilege)
 INTO problem FROM findings;
 IF problem IS NOT NULL THEN
   RAISE EXCEPTION 'FAIL: effective untrusted-role grants remain: %',problem;
 END IF;

 SELECT string_agg(format('%s:%s',name,privilege),', ' ORDER BY name,privilege)
 INTO problem
 FROM pg_temp.rlg_acl_rehearsal_baseline
 WHERE allowed IS DISTINCT FROM
   has_table_privilege('service_role',format('public.%I',name),privilege);
 IF problem IS NOT NULL THEN
   RAISE EXCEPTION 'FAIL: service_role privilege changed unexpectedly: %',problem;
 END IF;
 RAISE NOTICE 'PASS: 10 sensitive tables deny seven tested privileges to anon/authenticated; service_role effective privileges preserved';
END
$$;

\echo '=== ROLLBACK ALL trial ACL changes (required) ==='
ROLLBACK;
\echo '=== Rehearsal complete; existing grants and objects unchanged ==='
