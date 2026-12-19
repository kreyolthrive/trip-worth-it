# Rider Local Guide — release verification stage (December 19, 2026)

**Scope:** PR #10 remains **draft and unmerged**. Do not merge, publish, modify hosted Supabase, enable payouts, or recruit drivers based on the local test alone.

## Confirmed local HTTP integration PASS

User Mac executed the real disposable PostgreSQL 17 + PostgREST + Next.js HTTP QR journey at source SHA `3e58db0` with **exit code 0** and no remaining `rlg-e2e-` Docker containers. Synthetic QA driver A and B, issuance, HTTPS-targeted outbound redirects, signed HttpOnly cookie, scan/click persistence and deduplication, old-proof rejection after reassignment, and revocation all passed. This used the minimal base fixture plus **two** QR placement migrations; see `docs/RLG_LOCAL_POSTGREST_E2E.md`.

## Full history replay: new diagnostic, NOT YET EXECUTED

`tests/db/run-full-history-diagnostic.sh` inventories and sorts **every** SQL file in `supabase/migrations`, refuses duplicate 14-digit version names, starts a fresh local Docker `postgres:17` instance with `--network none` and **no published ports**, and attempts ordered replay under `psql -v ON_ERROR_STOP=1`. It reports the first failing filename and last SQL errors, then removes the temporary container and logs.

Unlike the QR-specific fixture runner, this diagnostic does **not** use the minimal QA fixture to fake missing tables. However, plain PostgreSQL lacks Supabase's managed `auth`, `storage`, `realtime`, extensions and bootstrap roles; failure at such a dependency should be reported as an environmental prerequisite, **not automatically classified as a defective migration**. Conversely, success on plain PostgreSQL does not prove a complete Supabase environment migration replay.

Run from clean `~/rlg-pr10-local-qa` after fetching latest PR head:

```bash
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD

bash tests/db/run-full-history-diagnostic.sh
echo "History diagnostic exit: $?"
docker ps -a --filter "name=rlg-history-"
```

No `npm ci` / `npm run build` is needed for this shell-only historical SQL diagnostic. Do **not** run `supabase db reset`, `supabase db push` or `supabase migration repair` against an existing local or hosted project to satisfy this gate.

## GitHub Actions CI: still failing, cause not verified

Read-only connector inspection of GitHub Actions run `50498686691` for branch SHA `a33973f` showed job `build-and-test` **conclusion failure** (job `155816935226`). The steps endpoint returned an empty step list and the log download failed with `404 BlobNotFound`. That evidence does **not** identify whether CI is failing at checkout, setup, tests, dependency install, or platform infrastructure. A local successful `npm run build` is not a substitute for CI.

Use the GitHub website's [Actions page](https://github.com/kreyolthrive/trip-worth-it/actions) to inspect the failing `Rider Local Guide CI` job and identify its exact first failure step. Do not change dependency versions, workflows or branch protection without the actual error. Provide the first failing step and its log (excluding secrets) for a targeted fix.

## Further required security verification

- Replay the **complete** schema/migration chain in a disposable Supabase-compatible environment, including actual auth/storage bootstrap; run independently reviewed Postgres role grants, RLS and trigger privilege checks.
- Assert that `anon` and `authenticated` cannot issue/revoke a QR placement, read private placement/assignment/event tables, or record QA events; check service-only operator RPC execute privileges.
- Verify signed proof expiry and tampering; driver suspension and missing driver; repeated/colliding issuance; reassignment/revocation under concurrency; untrusted query parameters cannot credit rewards.
- Verify internal operator authentication and denied unauthenticated mutation, including CSRF/origin controls, in a protected HTTPS preview.
- Inspect the latest CI run; require success on PR head and independent security review before any merge.
- Establish an **isolated hosted preview database** distinct from `rodtivwdexjxkdgjgpbl` only with explicit budget/hosting authorization and validated branch-scoped credentials, before phone QR testing.

**Decision:** Local minimal-fixture QR HTTP E2E **PASS**; full-history, Supabase integration security, CI, HTTPS and field pilot **NOT YET APPROVED**.
