# Rider Local Guide — P0 non-RLS privileges and dependency triage

**Observed:** December 24–25, 2026. **Status:** Draft security review; release NO-GO. **Production unchanged.**

## Evidence verified by Mac terminal

- `npm audit --omit=dev` returned **0 vulnerabilities**. This is a dependency-audit result for installed production package graph, **not an application security certification**.
- Full `npm audit` returned 17 issues (1 low, 10 moderate, 4 high, 2 critical), primarily within development/build/test tooling. Listed packages include `@babel/core`, `@vitest/mocker` / `vitest`, `brace-expansion`, `browserslist`, `cross-spawn`, `js-yaml`, `minimatch`, `semver`, `vite`, and `zod`. Some reported Windows-only issues may not apply to owner's Mac, but CI/build and developer supply-chain exposures still matter. No automatic dependency upgrades or package lockfile edits authorized; assess compatible patches and run tests/build after any reviewed change.
- Owner executed `tests/db/rlg-finance-placement-rpc-boundary-readonly.sql` against confirmed localhost `127.0.0.1:55432`: **PASS** on RLS for 13 financial/placement relations; restricted `anon`/`authenticated` EXECUTE for expected privileged RPCs; `rlg_reconcile_monetization` and `rlg_admin_qa_placement` are SECURITY DEFINER with configured search_path. The audit finished with `ROLLBACK` and made no database changes.
- **P0 finding:** Both `anon` and `authenticated` retain effective `TRUNCATE` and `TRIGGER` privileges (also extensive read/write ACLs) on **`rlg_transactions`, `rlg_commission_ledger`, `rlg_driver_reward_ledger`, `rlg_payout_batches`, and `rlg_payout_items`**. Vehicle placement and Stripe settlement tables observed denied these operations.
- PostgreSQL row security does NOT cover TRUNCATE/REFERENCES; `TRUNCATE` privilege is separate from DELETE and could permit wiping a table if no other constraints preclude execution. An RLS denied-row SELECT/UPDATE test does not establish protection against TRUNCATE. Similarly TRIGGER/REFERENCES rights require distinct hardening.
- Added `tests/db/rlg-non-rls-financial-privilege-p0-readonly.sql` to list dangerous effective ACLs on sensitive tables and current CREATE rights on public schema. **Not yet independently executed**.

References: PostgreSQL authoritative SQL documentation at https://www.postgresql.org/docs/current/ddl-rowsecurity.html and https://www.postgresql.org/docs/current/ddl-priv.html.

## Reviewed implementation plan — NOT APPLIED

1. Build a **least-privilege baseline migration** that revokes `TRUNCATE, TRIGGER, REFERENCES` at minimum from `PUBLIC`, `anon` and `authenticated` on sensitive finance, rewards, payout, merchant/driver-account and lead tables. Ideally revoke `ALL` on server-only tables, with explicit `service_role` grants to preserve vetted server workflows.
2. Address `postgres`/`supabase_admin` public-schema default ACLs carefully, *not* blanket global Supabase system roles. Confirm needed Supabase system grants, schema ownership, inheritance, public API exposure and service-role application contracts before changing owner default privileges.
3. Run the proposed migration **only** in a separately disposable local DB with complete historical replay. Test positive authorized service actions, negative anon/auth SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER permissions, financial invariant/idempotency tests, and migration rollback plan. **Never test destructive TRUNCATE directly on the retained diagnostic database or real data.** Use effective ACL introspection in retained environments.
4. Verify view ownership and privileged-function bodies, `search_path` resolution, default PUBLIC function EXECUTE; ensure public admin pages and privileged RPC routes require real authenticated operator context.
5. Run `npm run build`; CI failures remain separate from successful local Vitest/lint. Obtain full CI job diagnostics.
6. Only after these gates and independent review consider merge/deploy. Merchant billing, commission settlement, live QR attribution and driver payouts remain disabled.

**Release decision NO-GO. PR #11 draft. No hosted database connection, migration or service changes performed.**
