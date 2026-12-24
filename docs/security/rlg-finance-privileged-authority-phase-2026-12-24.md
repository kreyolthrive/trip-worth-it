# Rider Local Guide — Financial authority and driver reward hardening phase

**December 24, 2026. Draft PR #11 only. No deployment or live database changes. Release NO-GO.**

## Verified prior baseline

The owner replayed all 8 historic migrations against actual Supabase-managed roles on the isolated localhost `supabase_db_rlg-history-replay-dec24` bound `127.0.0.1:55432`. The read-only privilege inventory exposed 60 grouped findings: 12 grouped default ACL findings, 24 sensitive-table grant findings, 16 contact/financial column grants, eight PUBLIC EXECUTE helper functions. Follow-up tests under `SET LOCAL ROLE anon` and `authenticated` confirmed active RLS; synthetic SELECT-denial checks passed; selected INSERT-denial and UPDATE/DELETE no-op checks passed, with ROLLBACK.

These tests did not involve GoTrue or actual browser identities and do not authorize merchant billing, commissions, payouts, or a QR-reward pilot.

## Source audit observations

1. Historic SQL includes `rlg_commission_ledger`, `rlg_driver_reward_ledger`, `rlg_transactions`, payout batches/items, Stripe settlement/webhook tables, reconciliation routines, and vehicle-placement issuance/revocation. Table RLS is enabled. Many public table grants remain overly broad because local Supabase's bootstrap/default privileges grant both anon and authenticated extensive ACLs. This is an *excessive-grant risk*, not confirmed row exposure with zero policies.
2. Server-only `EXECUTE` grants exist for critical payment and admin functions. `rlg_reconcile_monetization` and `rlg_admin_qa_placement` are SECURITY DEFINER and have configured search paths. Their authorization is currently delegated to the server key. They require careful search-path, function owner, caller, input-validation, and signed/verifiable approval checks. A text parameter like `p_actor` is NOT identity proof; no public caller should have authority to invoke the placement admin function.
3. `app/api/local-discovery/leads/route.ts` made service-role calls to `rlg_submit_qualified_lead`, followed by `rlg_capture_qualified_lead_monetization_event` and `rlg_process_monetization_event` after a user submission. The qualified lead RPC can create a qualified `rlg_referrals` row whenever its `p_business_id` is nonnull. This meant that simply skipping the later capture step was **insufficient** to prevent an accounting precursor being created by an unapproved public conversion.
4. `app/api/business-actions/route.ts` made a service-role call to `rlg_record_business_action_with_referral`; the previous preview-only exemption did not cover production. This is another financial-attribution authority boundary.
5. Multiple server routes use `SUPABASE_SERVICE_ROLE_KEY`. Two internal report pages, `app/internal/pilot-metrics/page.tsx` and `app/internal/referral-proof/page.tsx`, read sensitive server-side data. No verified authorization middleware or user session check was identified in the inspected page handlers. This is a **potential internal-data exposure requiring an explicit authenticated admin gate**. Do not serve those screens with the service-role key merely because the URL begins with `/internal`. `robots: noindex` is not access control.

## Implemented draft changes — no production effect until reviewed and deployed

- `tests/db/rlg-finance-placement-rpc-boundary-readonly.sql`: read-only assertions for 13 finance/placement tables' RLS, expected RPC EXECUTE boundaries for both non-privileged roles, and SECURITY DEFINER/search_path constraints. Also inventories lingering table ACLs; DOES NOT execute financial RPCs or modify data.
- `app/api/local-discovery/leads/route.ts`: new default-off flag `RLG_FINANCIAL_OPERATIONS_ENABLED`. Unless strictly `true`, the legacy lead RPC receives **null** business ID, driver ID, attribution token and driver slug. Because the SQL `rlg_submit_qualified_lead` only creates or promotes a financial referral when business ID is set, this keeps a legitimate lead stored, but financial referral creation disabled. Downstream capture and processing are skipped. Return `attributed: false`, `financialProcessing: disabled`.
- `app/api/business-actions/route.ts`: global default-off flag blocks the legacy financial referral RPC across **all** environments, not just preview. Returns HTTP 202, recorded=false, without invoking service-role operations. This temporarily sacrifices legacy action recording to prevent unverified financial attribution.
- Regression tests added to existing `app/api/local-discovery/leads/route.test.ts` and `app/api/business-actions/route.test.ts` for the default-off route behavior. Existing test case for approved merchant explicitly opts into the old route path to retain its expected behavior.
- The flag is **NOT approval to turn it on**. Do NOT set `RLG_FINANCIAL_OPERATIONS_ENABLED=true` in any production, preview, or hosted environment until independent financial authorization controls, replay/forgery tests, webhook signature verification, identity-bound admin approvals, and release authorization are complete.

## Verification limits and CI

PR code and SQL tests were added to the draft branch. They have **not been executed locally on the owner's Mac**. A GitHub Actions run was observed with `conclusion: failure` at commit `b8efd37`. Attempts to read job logs returned unavailable/404 and step summaries were empty. Exact failure cause is **unknown**; do not call the code CI-verified or production-ready. A future passing workflow is required.

## Next release gates

- Run `npm test -- --run` or `npm test` and `npm run lint` from the GitHub draft checkout; inspect any failures rather than rerunning blindly. Run `tests/db/rlg-finance-placement-rpc-boundary-readonly.sql` exclusively on the validated isolated local Supabase database, never hosted.
- Add a tested centralized `requireAdmin` or authenticated application-layer gate to internal report routes and every financial/vehicle-placement endpoint; verify anonymous denial, expired token denial, invalid role, tenant ownership, and positive approved operator flows.
- Establish real GoTrue sessions in an isolated authentication stack, use PostgREST/HTTP integration, validate service-role key stays server-side.
- Verify signed Stripe webhook authentication, event idempotency/out-of-order handling, amount calculation, commission/reward invariants, payout hold periods, and two-person approval semantics under negative and positive synthetic scenarios. Do not send real Stripe network calls.
- Write and review a least-privilege Supabase migration only after assessing current public-directory read behavior and existing service-role contracts; never blindly revoke all Supabase system grants.
- Fix CI blocker before promoting the PR; obtain independent reviewer sign-off.

**Release NO-GO; PR draft and unmerged; no live billing, commission settlement or driver reward activation.**
