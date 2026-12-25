-- Read-only P0 detector: dangerous non-RLS table privileges.
-- Finance and driver ledgers must not grant TRUNCATE, TRIGGER or REFERENCES
-- to PUBLIC/anon/authenticated. RLS DOES NOT constrain TRUNCATE/REFERENCES.
\set ON_ERROR_STOP on
\pset pager off
BEGIN READ ONLY;
\echo '=== P0: TABLE OPERATIONS NOT GOVERNED BY ROW POLICIES ==='
WITH protected(name) AS (
 VALUES ('rlg_transactions'), ('rlg_commission_ledger'),
 ('rlg_driver_reward_ledger'), ('rlg_payout_batches'),
 ('rlg_payout_items'), ('rlg_merchant_accounts'), ('rlg_driver_accounts'),
 ('rlg_stripe_settlements'), ('rlg_stripe_webhook_events'),
 ('rlg_monetization_events'), ('rlg_vehicle_placements'),
 ('rlg_vehicle_assignments'), ('rlg_placement_admin_audit'),
 ('business_intake_leads'), ('drivers'), ('driver_earnings'),
 ('local_discovery_leads')
), roles(role_name) AS (VALUES ('anon'),('authenticated'))
SELECT t.name AS table_name, roles.role_name,
 has_table_privilege(roles.role_name,format('public.%I',t.name),'TRUNCATE') AS can_truncate,
 has_table_privilege(roles.role_name,format('public.%I',t.name),'TRIGGER') AS can_trigger,
 has_table_privilege(roles.role_name,format('public.%I',t.name),'REFERENCES') AS can_reference
FROM protected t CROSS JOIN roles
WHERE to_regclass(format('public.%I',t.name)) IS NOT NULL
 AND (has_table_privilege(roles.role_name,format('public.%I',t.name),'TRUNCATE')
   OR has_table_privilege(roles.role_name,format('public.%I',t.name),'TRIGGER')
   OR has_table_privilege(roles.role_name,format('public.%I',t.name),'REFERENCES'))
ORDER BY t.name,roles.role_name;
\echo '=== Schema CREATE authority for untrusted roles ==='
SELECT role_name, has_schema_privilege(role_name,'public','CREATE') AS public_schema_create
FROM (VALUES ('anon'),('authenticated')) roles(role_name);
\echo '=== Default table privileges are reviewed separately; no DDL executed ==='
ROLLBACK;
