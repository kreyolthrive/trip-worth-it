-- RLG negative write authorization test. Transaction-only synthetic data.
-- Only for the verified disposable local Supabase historical replay.
-- Never use with hosted projects or real customer records.
\set ON_ERROR_STOP on
\pset pager off
BEGIN;
SET LOCAL statement_timeout='15s';
\echo '=== Preflight: exact schema, denied-by-default public RLS policies ==='
DO $$
BEGIN
  IF current_database() <> 'postgres' OR current_user <> 'postgres'
    OR to_regclass('public.drivers') IS NULL
    OR to_regclass('public.business_intake_leads') IS NULL THEN
    RAISE EXCEPTION 'STOP: unexpected database, role or schema';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public') THEN
    RAISE EXCEPTION 'STOP: unexpected public RLS policies; test assumes zero';
  END IF;
  IF NOT ((SELECT relrowsecurity FROM pg_class WHERE oid='public.drivers'::regclass)
    AND (SELECT relrowsecurity FROM pg_class WHERE oid='public.business_intake_leads'::regclass)) THEN
    RAISE EXCEPTION 'STOP: expected RLS on sentinel tables';
  END IF;
  IF EXISTS (SELECT 1 FROM public.drivers WHERE driver_slug='rlg-rollback-write-sentinel')
    OR EXISTS (SELECT 1 FROM public.business_intake_leads
               WHERE email='rlg-rollback-write@example.invalid') THEN
    RAISE EXCEPTION 'STOP: synthetic sentinel collides with existing data';
  END IF;
END
$$;

INSERT INTO public.drivers (driver_slug,full_name,email)
VALUES ('rlg-rollback-write-sentinel','RLG SYNTHETIC WRITE SENTINEL',
        'rlg-rollback-driver@example.invalid');
INSERT INTO public.business_intake_leads
  (business_name,owner_name,email,category,consent_to_feature)
VALUES ('RLG SYNTHETIC WRITE SENTINEL','RLG SYNTHETIC OWNER',
        'rlg-rollback-write@example.invalid','synthetic-test',false);

\echo '=== anon writes must fail or affect zero rows ==='
SET LOCAL ROLE anon;
DO $$
DECLARE affected bigint;
BEGIN
 IF current_user <> 'anon'
    OR NOT row_security_active('public.drivers'::regclass)
    OR NOT row_security_active('public.business_intake_leads'::regclass) THEN
    RAISE EXCEPTION 'STOP: anon RLS inactive';
 END IF;
 BEGIN
   INSERT INTO public.drivers(driver_slug,full_name)
   VALUES ('rlg-unauthorized-anon-insert','RLG DENIED');
   RAISE EXCEPTION 'FAIL: anon INSERT unexpectedly succeeded';
 EXCEPTION WHEN insufficient_privilege THEN
   RAISE NOTICE 'PASS: anon INSERT denied by RLS/ACL';
 END;
 UPDATE public.drivers SET full_name='RLG UNAUTHORIZED'
 WHERE driver_slug='rlg-rollback-write-sentinel';
 GET DIAGNOSTICS affected = ROW_COUNT;
 IF affected <> 0 THEN RAISE EXCEPTION 'FAIL: anon UPDATE affected % rows',affected; END IF;
 DELETE FROM public.drivers WHERE driver_slug='rlg-rollback-write-sentinel';
 GET DIAGNOSTICS affected = ROW_COUNT;
 IF affected <> 0 THEN RAISE EXCEPTION 'FAIL: anon DELETE affected % rows',affected; END IF;
 RAISE NOTICE 'PASS: anon UPDATE and DELETE touched zero synthetic driver rows';
END
$$;

\echo '=== authenticated writes must fail or affect zero rows ==='
SET LOCAL ROLE authenticated;
DO $$
DECLARE affected bigint;
BEGIN
 IF current_user <> 'authenticated'
    OR NOT row_security_active('public.drivers'::regclass)
    OR NOT row_security_active('public.business_intake_leads'::regclass) THEN
    RAISE EXCEPTION 'STOP: authenticated RLS inactive';
 END IF;
 BEGIN
   INSERT INTO public.business_intake_leads
     (business_name,owner_name,category,consent_to_feature)
   VALUES ('RLG UNAUTHORIZED','RLG UNAUTHORIZED','synthetic-test',false);
   RAISE EXCEPTION 'FAIL: authenticated INSERT unexpectedly succeeded';
 EXCEPTION WHEN insufficient_privilege THEN
   RAISE NOTICE 'PASS: authenticated INSERT denied by RLS/ACL';
 END;
 UPDATE public.business_intake_leads SET owner_name='RLG UNAUTHORIZED'
 WHERE email='rlg-rollback-write@example.invalid';
 GET DIAGNOSTICS affected = ROW_COUNT;
 IF affected <> 0 THEN RAISE EXCEPTION 'FAIL: authenticated UPDATE affected % rows',affected; END IF;
 DELETE FROM public.business_intake_leads
 WHERE email='rlg-rollback-write@example.invalid';
 GET DIAGNOSTICS affected = ROW_COUNT;
 IF affected <> 0 THEN RAISE EXCEPTION 'FAIL: authenticated DELETE affected % rows',affected; END IF;
 RAISE NOTICE 'PASS: authenticated UPDATE and DELETE touched zero synthetic lead rows';
END
$$;
ROLLBACK;
\echo '=== ROLLBACK complete; no synthetic data persisted ==='
