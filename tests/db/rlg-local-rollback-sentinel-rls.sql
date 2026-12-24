-- Rider Local Guide isolated local-only role negative read test.
-- This creates two SYNTHETIC sentinel rows INSIDE ONE TRANSACTION and ROLLS BACK.
-- Never run against hosted Supabase, customer data, or a non-isolated database.
-- PostgreSQL authenticated role simulation is not an Auth/JWT/HTTP request test.
\set ON_ERROR_STOP on
\pset pager off
\echo '=== Verify exact local database and strict baseline gate ==='
DO $$
BEGIN
 IF current_database() <> 'postgres'
    OR to_regclass('public.business_intake_leads') IS NULL
    OR to_regclass('public.drivers') IS NULL THEN
   RAISE EXCEPTION 'STOP: unexpected database or missing tables';
 END IF;
 IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public') THEN
   RAISE EXCEPTION 'STOP: expected zero policies for historical replay';
 END IF;
 IF NOT (SELECT bool_and(relrowsecurity) FROM pg_class
   WHERE oid IN ('public.business_intake_leads'::regclass,'public.drivers'::regclass)) THEN
   RAISE EXCEPTION 'STOP: expected RLS enabled on both tables';
 END IF;
END
$$;

BEGIN;
SET LOCAL statement_timeout = '15s';
\echo '=== Insert disposable synthetic records as postgres (transaction scoped) ==='
INSERT INTO public.business_intake_leads
  (business_name,owner_name,email,category,consent_to_feature)
VALUES
  ('RLG LOCAL AUDIT SENTINEL - NOT A BUSINESS','RLG SYNTHETIC OWNER',
   'rlg-synthetic-local-audit@example.invalid','synthetic-test',false);
INSERT INTO public.drivers (driver_slug,full_name,email)
VALUES ('rlg-synthetic-audit-dec24','RLG SYNTHETIC DRIVER',
        'rlg-synthetic-driver@example.invalid');

DO $$
BEGIN
 IF (SELECT count(*) FROM public.business_intake_leads
     WHERE email='rlg-synthetic-local-audit@example.invalid') <> 1
 OR (SELECT count(*) FROM public.drivers
     WHERE driver_slug='rlg-synthetic-audit-dec24') <> 1 THEN
   RAISE EXCEPTION 'STOP: synthetic fixture missing or ambiguous';
 END IF;
END
$$;
\echo '=== anon role: sensitive synthetic rows must be invisible ==='
SET LOCAL ROLE anon;
DO $$
BEGIN
 IF current_user <> 'anon'
    OR NOT row_security_active('public.business_intake_leads'::regclass)
    OR NOT row_security_active('public.drivers'::regclass) THEN
   RAISE EXCEPTION 'STOP: anon RLS not active';
 END IF;
 IF EXISTS (SELECT 1 FROM public.business_intake_leads
      WHERE email='rlg-synthetic-local-audit@example.invalid')
 OR EXISTS (SELECT 1 FROM public.drivers
      WHERE driver_slug='rlg-synthetic-audit-dec24') THEN
   RAISE EXCEPTION 'FAIL: anon can see synthetic sensitive records';
 END IF;
 RAISE NOTICE 'PASS: anon cannot SELECT synthetic lead/driver rows';
END
$$;
\echo '=== authenticated role: same synthetic records must be invisible ==='
SET LOCAL ROLE authenticated;
DO $$
BEGIN
 IF current_user <> 'authenticated'
    OR NOT row_security_active('public.business_intake_leads'::regclass)
    OR NOT row_security_active('public.drivers'::regclass) THEN
   RAISE EXCEPTION 'STOP: authenticated RLS not active';
 END IF;
 IF EXISTS (SELECT 1 FROM public.business_intake_leads
      WHERE email='rlg-synthetic-local-audit@example.invalid')
 OR EXISTS (SELECT 1 FROM public.drivers
      WHERE driver_slug='rlg-synthetic-audit-dec24') THEN
   RAISE EXCEPTION 'FAIL: authenticated can see synthetic sensitive records';
 END IF;
 RAISE NOTICE 'PASS: authenticated cannot SELECT synthetic lead/driver rows';
END
$$;
ROLLBACK;
\echo '=== ROLLBACK complete: synthetic records not persisted ==='
