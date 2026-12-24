# Rider Local Guide — Privilege audit: broad grants in eight-migration local replay

**Date:** December 24, 2026. **Release:** NO-GO. **Scope:** isolated local Supabase replay only.

## Owner-executed audit

The owner checked out PR #11 at `434abbf` and verified that `supabase_db_rlg-history-replay-dec24` is actually bound to `127.0.0.1:55432`; `public.rlg_merchant_accounts` exists following the successful 8/8 SQL replay. `tests/db/rlg-effective-permissions-readonly.sql` ran to completion and rolled back without mutation.

**Observed:** all 30 public relations have RLS enabled on tables, but **zero public policies**. This is presently fail-closed for ordinary non-bypass database roles on those tables (subject to other pathways). Nevertheless, multiple foundational tables have excessive effective `SELECT/INSERT/UPDATE/DELETE` privileges for both `anon` and `authenticated`, including `business_intake_leads`, `drivers`, `rlg_businesses`, `rlg_merchant_accounts`, `rlg_driver_accounts`, `rlg_transactions`, `rlg_referrals`, `rlg_commission_ledger`, `rlg_driver_reward_ledger`, `rlg_payout_batches` and `rlg_payout_items`.

**Sensitive columns with effective SELECT grant** to `anon` and `authenticated` included `business_intake_leads.owner_name/email/phone`, `drivers.full_name/email/phone`, `rlg_driver_accounts.stripe_account_id` and `rlg_merchant_accounts.stripe_account_id`. These grants are **not evidence that any row is readable while RLS denies rows**; they are real, unnecessary attack surface and become dangerous if a permissive policy or bypass is introduced later.

Other specific observations:
- The `rlg_admin_qa_placement` function and `rlg_reconcile_monetization` are `SECURITY DEFINER`, while EXECUTE for `PUBLIC`, `anon` and `authenticated` is reported false. This is positive but the function bodies, ownership and `search_path` still require review.
- Several trigger-helper functions such as `rlg_guard_driver_reward_update`, `rlg_guard_referral_update`, `rlg_prevent_ledger_mutation` and `rlg_set_updated_at` retain PUBLIC EXECUTE grants. Those functions might be trigger-only and not directly callable, but privileges should be minimized after inspecting function types and application assumptions.
- Broad default grants on public tables, functions and sequences were observed for object owners `postgres` and `supabase_admin`, granting `anon` and `authenticated` extensive future privileges. These may originate from the Supabase bootstrap rather than the structural baseline. Exact provenance needs review before changing defaults.
- Existing financial and admin RPCs report server-only EXECUTE in the local catalog.
- `service_role` has BYPASSRLS and is reserved for server-side code. Actual authenticated operator access and negative tests have NOT been performed.

## Next audit: read-only fail-closed findings

A supplementary script `tests/db/rlg-release-privilege-findings-readonly.sql` inventories findings for:
1. public tables lacking RLS;
2. effective broad grants to `anon/authenticated` on explicitly sensitive tables;
3. effective SELECT privilege on sensitive contact/financial columns;
4. PUBLIC EXECUTE on functions;
5. default privileges granted to `anon/authenticated`.

Run against the exact verified isolated container only:

```bash
cd ~/rlg-pr10-local-qa
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
DB=supabase_db_rlg-history-replay-dec24
test "$(docker port "$DB" 5432/tcp)" = '127.0.0.1:55432' || { echo 'BLOCKED: wrong DB'; exit 1; }
test "$(docker exec "$DB" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -Atqc "select to_regclass('public.rlg_merchant_accounts') is not null")" = t || { echo 'BLOCKED: expected schema missing'; exit 1; }
docker exec -i "$DB" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < tests/db/rlg-release-privilege-findings-readonly.sql
```

The findings query is a read-only report and does **not** produce a PASS release decision. Its findings are intentionally conservative (table grants and RLS are separate checks). **Do not automatically revoke grants, install policies or apply a production migration based solely on this report.** Determine service role usage, real application access paths and permission inheritance, then propose reviewed least-privilege changes within another truly disposable database and run negative role tests. Protect business-owner contact details and money flows before enabling any hosted features.

**PR #11 remains draft, not merged. No production changes. Pilot, QR deployment, merchant subscriptions, driver rewards and commission settlement remain NO-GO.**
