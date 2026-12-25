# RLG role privilege inventory — 60 grouped findings confirmed

**Owner observation:** December 24, 2026. **Scope:** isolated local Supabase `supabase_db_rlg-history-replay-dec24`, loopback bound `127.0.0.1:55432`. **Release:** NO-GO.

At commit `e8ad7e0`, the owner ran `tests/db/rlg-release-privilege-findings-readonly.sql` successfully; transaction finished with `ROLLBACK`. It returned **60 findings**:

- 12 grouped default ACL grants: `postgres` and `supabase_admin`, each with `anon` and `authenticated` privileges for public-schema tables (SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER/MAINTAIN), functions (EXECUTE), and sequences (USAGE/SELECT/UPDATE).
- 24 sensitive-table grant findings across 12 tables x two public-facing roles.
- 16 sensitive-column SELECT grants across eight columns x two roles (lead/driver PII, Stripe account identifiers).
- 8 publicly executable helper functions. These names are trigger/utility functions; evidence of privilege does not establish direct exploitation.

No RLS-disabled-table findings were produced; earlier catalog audit found all current public base tables have RLS enabled but no `public` policies. **Object privileges are not row access:** this read-only audit cannot prove actual rows are exposed or inaccessible with user sessions; it also says nothing definitive about cloud environment or future schema changes.

## Next check

`tests/db/rlg-role-rls-readonly-verification.sql` is a new read-only follow-up that explicitly `SET LOCAL ROLE anon` and `authenticated` in separate transactions, verifying `current_user`, `row_security_active()` on sensitive relations and the zero-policy count. It does not insert rows, call mutating functions, or establish complete authorization safety. Requires manual test execution and review.

Before running on the Mac, check `docker port supabase_db_rlg-history-replay-dec24 5432/tcp` equals `127.0.0.1:55432`. Do NOT run on hosted Supabase or other local stacks. Later negative tests must be designed with safe synthetic fixtures, review of RPC signatures, and Auth provider tests to prove actual protection. Evaluate broad defaults before writing a reviewed least-privilege migration; no automatic REVOKE on the cloud.

**Draft PR #11 remains unmerged, production untouched, pilot NO-GO.**
