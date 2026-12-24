# RLG real role RLS activation accepted; transactional sentinel test pending

**Observed December 24, 2026, isolated local-only test, release NO-GO.**

The owner checked out PR #11 head b7917f2 and ran `tests/db/rlg-role-rls-readonly-verification.sql` against the independently verified local container `supabase_db_rlg-history-replay-dec24` on `127.0.0.1:55432`. The statements finished normally in separate `BEGIN READ ONLY` / `ROLLBACK` sessions.

As `SET LOCAL ROLE anon` and as `SET LOCAL ROLE authenticated`:
- `current_user` matched the requested role;
- `row_security_active()` returned true for `business_intake_leads`, `drivers`, `rlg_merchant_accounts`, `rlg_transactions`, and `rlg_payout_items`;
- `pg_policies` for public schema returned 0 rows.

These facts demonstrate genuine role-level RLS activation in PostgreSQL. They do NOT prove that a seeded sensitive row is invisible; nor do they verify GoTrue JWTs, view definitions, trigger semantics, SECURITY DEFINER functions, PostgREST, web UI, or hosted Supabase.

## Rollback-only negative row visibility follow-up

`tests/db/rlg-local-rollback-sentinel-rls.sql` is an intentionally local, preflighted **transactional synthetic fixture test**. It verifies exact expected schema, enabled RLS and zero policies, then inserts synthetic rows in `business_intake_leads` and `drivers` under the privileged local Postgres session. With each `SET LOCAL ROLE` it checks that the sentinel rows are invisible to `anon` and `authenticated`. The transaction uses `ROLLBACK` to prevent persistent changes. A SQL error may abort the transaction without running the explicit ROLLBACK line; `psql` on this standalone connection will roll back any open transaction when it disconnects.

Run only after checking the exact isolated DB container and loopback mapping. The test uses only fabricated `example.invalid` addresses and no real contact records.

```bash
cd ~/rlg-pr10-local-qa
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
DB=supabase_db_rlg-history-replay-dec24
test "$(docker port "$DB" 5432/tcp)" = '127.0.0.1:55432' || { echo BLOCKED; exit 1; }
docker exec -i "$DB" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < tests/db/rlg-local-rollback-sentinel-rls.sql
```

Only successful results with notices for both roles, plus a final `ROLLBACK`, count as evidence; errors are blockers, not passes. This checks read visibility, not INSERT/UPDATE/DELETE resistance. RLS remains enabled with zero public policies, broad table/default grants persist, therefore production security remains NO-GO.

**No PR merge, production SQL, pilot QR distribution, merchant charging, or driver rewards approved.**
