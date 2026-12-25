# RLG 10-table non-RLS privilege exposure: rollback-only ACL rehearsal

**Evidence received:** isolated local historical Supabase replay, December 25, 2026.
**Release:** NO-GO. **Change status:** draft PR #11 only. Neither hosted Supabase nor the retained diagnostic DB has had privileges permanently changed.

## Confirmed P0 scope

On `supabase_db_rlg-history-replay-dec24`, confirmed bound `127.0.0.1:55432`, the owner ran `tests/db/rlg-non-rls-financial-privilege-p0-readonly.sql` and received exactly **20 rows** (10 tables × `anon`/`authenticated`). All 20 combinations reported effective `TRUNCATE=true`, `TRIGGER=true`, `REFERENCES=true`.

Affected tables: `business_intake_leads`, `drivers`, `driver_earnings`, `rlg_commission_ledger`, `rlg_driver_accounts`, `rlg_driver_reward_ledger`, `rlg_merchant_accounts`, `rlg_payout_batches`, `rlg_payout_items`, `rlg_transactions`. Both untrusted roles had `CREATE=false` on public schema. RLS cannot constrain TRUNCATE or REFERENCES. Object-level grants therefore remain a P0 release blocker independent of RLS's current deny-all row policy posture.

These 20 rows are findings, not evidence that any TRUNCATE command ran. **No destructive commands were executed in the audit.**

## New rollback-only ACL rehearsal

`tests/db/rlg-rollback-sensitive-acl-rehearsal.sql` is a test script, NOT a new deployed migration:
- Requires the expected local `postgres` database/connection role, managed Supabase roles, ten original tables and zero public RLS policies.
- Opens one transaction and snapshots effective `service_role` privileges on seven table actions.
- Runs `REVOKE ALL ON TABLE ... FROM PUBLIC, anon, authenticated` for these ten tables only **inside that transaction**. This is an intentionally narrowed preliminary trial, not a finalized least-privilege policy for every public schema relation.
- Asserts both untrusted roles have no SELECT/INSERT/UPDATE/DELETE/TRUNCATE/TRIGGER/REFERENCES privileges; asserts service_role effective permissions on each table and privilege remained exactly as before.
- Always ends the successful path in `ROLLBACK`; if `psql -v ON_ERROR_STOP=1` exits with an error, the stand-alone database session closing aborts any uncommitted transaction.

**Do not execute this script against hosted databases, the legacy auth-stack, or any non-disposable DB with real data.** Use only the verified isolated historical replay and confirm local port mapping first. No production deployment is authorized.

### Local execution

```bash
cd ~/rlg-pr10-local-qa
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
DB=supabase_db_rlg-history-replay-dec24
test "$(docker port "$DB" 5432/tcp)" = '127.0.0.1:55432' || exit 1
docker exec -i "$DB" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < tests/db/rlg-rollback-sensitive-acl-rehearsal.sql
```

Only a PASS NOTICE plus final `ROLLBACK` counts as rehearsal success. Failure is diagnostic; stop and analyze real role inheritance/default ACLs, then correct script if necessary. This does not establish legitimate service workflow correctness or real GoTrue + PostgREST authorization.

## Remediation still required

1. Design proper least-privilege grants and stable default ACLs for newly created public-schema tables. Include access needed by discovery/review features and server-side workflows. Distinguish plain service-role catalog privileges from application-level authorization.
2. Verify database ACL changes in a separately disposable replay, including negative privileged table operation tests and positive verified service paths.
3. Review financial and placement RPC authority; real Auth/JWT operator session and approval separation; Stripe signature/idempotency and reward lifecycle.
4. Fix GitHub CI (local Vitest 146 tests and lint 0 errors were verified, but GitHub CI still flagged a failure); ensure Next build passes.
5. Resolve dev-tool security advisories in reviewed, compatible lockfile changes: `npm audit --omit=dev` reported 0 vulnerabilities; full audit reported 17.

**PR #11 remains draft and unmerged. No merchant charging or driver rewards.**
