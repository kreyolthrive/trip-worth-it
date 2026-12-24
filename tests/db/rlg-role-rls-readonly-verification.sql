-- RLG: verify database ROLE/RLS activation without inserting, modifying, or exposing row data.
-- Execute only against the localhost-only isolated Supabase replay database.
-- This validates role context and whether RLS is active on sensitive relations.
-- It is NOT a seeded negative access test or proof that privileged RPCs are safe.
\set ON_ERROR_STOP on
\pset pager off
\echo '=== anon role context (transaction read only) ==='
BEGIN READ ONLY;
SET LOCAL ROLE anon;
SELECT current_user AS active_role,
       session_user AS connection_role,
       row_security_active('public.business_intake_leads'::regclass) AS leads_rls_active,
       row_security_active('public.drivers'::regclass) AS drivers_rls_active,
       row_security_active('public.rlg_merchant_accounts'::regclass) AS merchant_rls_active,
       row_security_active('public.rlg_transactions'::regclass) AS transactions_rls_active,
       row_security_active('public.rlg_payout_items'::regclass) AS payout_rls_active;
SELECT count(*) AS public_policy_count FROM pg_policies WHERE schemaname='public';
ROLLBACK;

\echo '=== authenticated role context (transaction read only) ==='
BEGIN READ ONLY;
SET LOCAL ROLE authenticated;
SELECT current_user AS active_role,
       session_user AS connection_role,
       row_security_active('public.business_intake_leads'::regclass) AS leads_rls_active,
       row_security_active('public.drivers'::regclass) AS drivers_rls_active,
       row_security_active('public.rlg_merchant_accounts'::regclass) AS merchant_rls_active,
       row_security_active('public.rlg_transactions'::regclass) AS transactions_rls_active,
       row_security_active('public.rlg_payout_items'::regclass) AS payout_rls_active;
SELECT count(*) AS public_policy_count FROM pg_policies WHERE schemaname='public';
ROLLBACK;

\echo '=== Role-level RLS activation only; does not validate row access, identity, or RPC semantics ==='
