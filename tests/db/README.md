# PR #10 — Disposable local PostgreSQL QA

This harness tests Rider Local Guide's **vehicle placement migrations** without accessing any Supabase project. It does **not** replace the full historical migration replay or hosted Supabase integration test.

## Requirements

- An authorized local checkout of `kreyolthrive/trip-worth-it` on `feat/rlg-qr-journey-continuation-20261215`.
- Docker Engine or Colima/Docker Desktop already running.
- A local `postgres:17` Docker image available. First-time image download uses normal Docker network access. The **running database container has no network and publishes no ports**.
- No `.env` file, production credentials, or Supabase login is required.

From the repository root:

```bash
bash tests/db/run-pr10-local-qa.sh
```

The script creates a uniquely named disposable PostgreSQL 17 container, runs `psql -X -v ON_ERROR_STOP=1` for every fixture and migration, then executes lifecycle and concurrent-operation assertions. All state is removed by the exit trap even when a test fails. No remote database connection string is accepted.

### Coverage and acceptance conditions

| Test | Expected outcome |
| --- | --- |
| Minimal dependency fixture | Two base tables, existing-function stubs, `anon`/`authenticated`/`service_role` roles |
| PR #9 migration | PostgreSQL parses schema, RLS, indexes, triggers, verification view |
| PR #10 migration | PostgreSQL parses operator audit table, trigger replacements and operator RPC |
| Issue | Hashed QR stored; approved initial driver assignment; clear QR secret never persisted |
| Replay/inactive driver | Operator request replay and inactive driver rejected |
| Business action | Event accepted once for active assignment and active business; duplicate key ignored |
| Append-only evidence | Event UPDATE rejected |
| Reassign | Previous assignment closed; new driver assigned; historical row unchanged |
| Old signed context | Simulated event against old assignment rejected by database |
| Revoke | Placement and current assignment revoked; historical event retained |
| ACL | `anon` cannot call operator RPC; public table access denied |
| Concurrent issuance | Exactly one of two competing requests with identical token hash commits |
| Concurrent replace/revoke | Final placement revoked, zero active assignments, regardless of order |

The sequential assertions run inside a transaction that is deliberately rolled back. Concurrency assertions run in separate SQL sessions and persist **only inside the disposable container**.

**Pass evidence required:** exit code 0, every printed `[QA] PASS` line, successful migration statements, no unexpected SQL errors, and saved terminal output. Do not label a test as passed merely because it is present in the repository.

## Boundaries

This fixture deliberately replaces previously deployed Rider Local Guide financial trigger functions with no-op definitions **only inside the ephemeral test database**. It is intended to compile and test the two placement migrations in isolation. It cannot validate interactions with the real August migration implementations.

For full acceptance, also replay the complete historical migrations against a Supabase-compatible **local** database and execute the same lifecycle cases there. The current project schema snapshot refers to Supabase-specific extensions and roles; those dependencies must be met before treating full replay as equivalent to hosted Supabase.

Run the repository checks separately once npm dependencies are installed:

```bash
npm ci
npm test
npm run lint
npx tsc --noEmit
npm run build
```

Finally, an independent preview environment must verify PostgREST, signed cookies, RLS grants, revocation, QR-to-business redirects and QA event storage. No payment or Driver Ambassador Reward may be issued from a scan or unverified click.

**No GO criteria:** any migration failure, duplicated issuance, accepted stale assignment event, historical mutation, unauthorized table access, missing mandatory audit, failed build or missing HTTP test evidence.

Do not apply these files to `rodtivwdexjxkdgjgpbl` (main Rider Local Guide), BizSproutAI or MotiveCrewAI databases. Do not merge PR #10 or deploy without separate owner approval.
