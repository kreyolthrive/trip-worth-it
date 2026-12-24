-- Rider Local Guide financial/placement authority boundary test.
-- Isolated local historical-replay Supabase database ONLY.
-- This checks PostgreSQL role privileges and RLS; no RPCs are invoked.
-- This DOES NOT verify payment calculation correctness or HTTP authentication.
\set ON_ERROR_STOP on
\pset pager off
BEGIN READ ONLY;
SET LOCAL statement_timeout = '15s';
\echo '=== Strict financial/placement role boundary assertions ==='
DO $rlg$
DECLARE
  problem text;
BEGIN
  IF current_database() <> 'postgres' OR current_user <> 'postgres' THEN
    RAISE EXCEPTION 'BLOCKED: unexpected database or privileged test connection';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon' AND NOT rolbypassrls)
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated' AND NOT rolbypassrls)
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role' AND rolbypassrls) THEN
    RAISE EXCEPTION 'BLOCKED: expected Supabase-managed role properties missing';
  END IF;

  WITH expected_tables(name) AS (
    VALUES ('rlg_transactions'), ('rlg_commission_ledger'),
    ('rlg_driver_reward_ledger'), ('rlg_payout_batches'), ('rlg_payout_items'),
    ('rlg_stripe_settlements'), ('rlg_stripe_webhook_events'),
    ('rlg_monetization_events'), ('rlg_vehicle_placements'),
    ('rlg_vehicle_assignments'), ('rlg_placement_admin_audit'),
    ('rlg_merchant_accounts'), ('rlg_driver_accounts')
  )
  SELECT string_agg(t.name, ', ' ORDER BY t.name)
    INTO problem
  FROM expected_tables t LEFT JOIN pg_class c
    ON c.oid=to_regclass(format('public.%I',t.name))
  WHERE c.oid IS NULL OR NOT c.relrowsecurity;
  IF problem IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: missing financial/placement RLS: %', problem;
  END IF;

  WITH expected_functions(name) AS (
    VALUES ('rlg_admin_qa_placement'),
    ('rlg_reconcile_monetization'),
    ('rlg_mark_payable_driver_rewards'),
    ('rlg_prepare_qualified_lead_settlement'),
    ('rlg_record_stripe_settlement_submission'),
    ('rlg_record_stripe_settlement_request_failure'),
    ('rlg_apply_stripe_settlement_webhook'),
    ('rlg_capture_qualified_lead_monetization_event'),
    ('rlg_process_monetization_event'),
    ('rlg_record_business_action_with_referral'),
    ('rlg_submit_qualified_lead')
  ),
  live AS (
    SELECT e.name, p.oid,
      has_function_privilege('anon',p.oid,'EXECUTE') AS anon_can_execute,
      has_function_privilege('authenticated',p.oid,'EXECUTE') AS auth_can_execute,
      has_function_privilege('service_role',p.oid,'EXECUTE') AS service_can_execute
    FROM expected_functions e
    LEFT JOIN pg_proc p ON p.proname=e.name
      AND p.pronamespace='public'::regnamespace
  )
  SELECT string_agg(
    name||COALESCE(' [oid '||oid::text||']',' [missing]'),
    ', ' ORDER BY name
  ) INTO problem
  FROM live
  WHERE oid IS NULL OR anon_can_execute IS DISTINCT FROM false
    OR auth_can_execute IS DISTINCT FROM false
    OR service_can_execute IS DISTINCT FROM true;
  IF problem IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: privileged RPC execute boundary drift: %', problem;
  END IF;

  WITH expected_definers(name) AS (
    VALUES ('rlg_reconcile_monetization'), ('rlg_admin_qa_placement')
  )
  SELECT string_agg(e.name, ', ' ORDER BY e.name) INTO problem
  FROM expected_definers e
  LEFT JOIN pg_proc p ON p.proname=e.name
     AND p.pronamespace='public'::regnamespace
  WHERE p.oid IS NULL OR NOT p.prosecdef OR
    NOT EXISTS (
      SELECT 1 FROM unnest(COALESCE(p.proconfig,ARRAY[]::text[])) config
      WHERE replace(config,' ','') = 'search_path=public,pg_temp'
    );
  IF problem IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: SECURITY DEFINER/search_path contract drift: %', problem;
  END IF;

  RAISE NOTICE 'PASS: financial and placement RLS enabled; restricted RPC EXECUTE role boundaries; required definers have search_path';
END
$rlg$;

\echo '=== Catalog evidence: grants that still require remediation (NOT a release PASS) ==='
WITH protected(name) AS (
 VALUES ('rlg_transactions'),('rlg_commission_ledger'),('rlg_driver_reward_ledger'),
 ('rlg_payout_batches'),('rlg_payout_items'),('rlg_stripe_settlements'),
 ('rlg_vehicle_placements'),('rlg_vehicle_assignments'),('rlg_placement_admin_audit')
), roles(role_name) AS (VALUES ('anon'),('authenticated'))
SELECT t.name AS object_name, roles.role_name,
 has_table_privilege(roles.role_name,format('public.%I',t.name),'SELECT') AS can_select,
 has_table_privilege(roles.role_name,format('public.%I',t.name),'INSERT') AS can_insert,
 has_table_privilege(roles.role_name,format('public.%I',t.name),'UPDATE') AS can_update,
 has_table_privilege(roles.role_name,format('public.%I',t.name),'DELETE') AS can_delete,
 has_table_privilege(roles.role_name,format('public.%I',t.name),'TRUNCATE') AS can_truncate,
 has_table_privilege(roles.role_name,format('public.%I',t.name),'TRIGGER') AS can_trigger
FROM protected t CROSS JOIN roles
ORDER BY t.name,roles.role_name;

\echo '=== Public privileged RPC inventory (no execution) ==='
SELECT p.proname,pg_get_function_identity_arguments(p.oid) AS signature,
 p.prosecdef AS security_definer,
 has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute
FROM pg_proc p
WHERE p.pronamespace='public'::regnamespace
  AND (p.prosecdef OR p.proname LIKE 'rlg_%settlement%' OR p.proname LIKE 'rlg_%reward%')
ORDER BY p.proname;
ROLLBACK;
\echo '=== Diagnostic complete. Release NO-GO until least privilege and real Auth/JWT/HTTP checks. ==='
