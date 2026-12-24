# RLG isolated sentinel read access test accepted — 2026-12-24

**Status:** One specific local security gate PASS, full release NO-GO. No changes to live Supabase or payment systems.

The owner ran `tests/db/rlg-local-rollback-sentinel-rls.sql` on `supabase_db_rlg-history-replay-dec24` after verifying Docker's actual port publication `127.0.0.1:55432` and checkout at commit `21d6fe6`.

Observed output:
- The script verified `public.drivers` and `public.business_intake_leads` exist, RLS enabled, zero public RLS policies.
- It inserted **one synthetic driver row** and **one synthetic business intake lead** in a transaction and confirmed both existed as `postgres`.
- `SET LOCAL ROLE anon` followed by SQL checks produced `PASS: anon cannot SELECT synthetic lead/driver rows`.
- `SET LOCAL ROLE authenticated` followed by SQL checks produced `PASS: authenticated cannot SELECT synthetic lead/driver rows`.
- The SQL ended in **ROLLBACK**, leaving no persisted sentinels.

This proves only negative **SELECT** visibility for those two sentinel records under PostgreSQL role impersonation in the isolated local historical schema. It is stronger than checking RLS flags alone but does **not** verify all tables, row write boundaries, real Supabase Auth/JWTs, public views/RPCs, or hosted project behavior. The 60 previously found effective privileges (12 default-grant groups; 24 table grant entries; 16 column grants; eight public function execute grants) are unchanged.

## Next staged test

Added `tests/db/rlg-local-rollback-write-denial.sql` at commit `1ab3c8b`: create disposable sentinel driver and lead in a transaction; set roles and assert attempted `INSERT` is rejected and `UPDATE`/`DELETE` do not touch synthetic sentinel rows; finish with ROLLBACK. **Not yet run.** The test is intentionally narrow and does not grant, revoke, deploy or manipulate billing.

To execute on owner's Mac only:
```bash
cd ~/rlg-pr10-local-qa
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
DB=supabase_db_rlg-history-replay-dec24
test "$(docker port "$DB" 5432/tcp)" = '127.0.0.1:55432' || exit 1
docker exec -i "$DB" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < tests/db/rlg-local-rollback-write-denial.sql
```

An error or missing explicit PASS/ROLLBACK is not a security pass. Do not rerun with relaxed permissions or on any hosted database. Confirm locally scoped database/role and assess whether exception traces indicate a test design issue rather than security failure.

**PR #11 remains draft, unmerged. Commercial/pilot activation and production remain NO-GO.**
