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


## December 19 — full-history diagnostic: STOPPED AT ORIGINAL BASELINE DEPENDENCY

The user executed `bash tests/db/run-full-history-diagnostic.sh` at commit `3ca33ae`. The runner inventoried **8** migration files, oldest `20260820180222_rlg_monetization_foundation.sql`, newest `20261215171000_rlg_vehicle_placement_admin_qa.sql`. On a fresh, network-isolated PostgreSQL 17 instance, the very first migration stopped with `ERROR: relation "public.rlg_businesses" does not exist`. **0 of 8** migrations applied successfully; runner exit **1**. The `rlg-history-` container was removed as designed.

Repository inspection identified an older checked-in baseline, `supabase/schema-snapshots/20260819145556_remote_schema.sql`, containing definitions for `public.rlg_businesses`, `public.drivers` and `public.business_actions`. The oldest tracked migration is therefore **not self-contained on empty PostgreSQL**; it assumes an existing base schema. The snapshot also references Supabase-managed extensions `supabase_vault` and `pg_stat_statements`, `supabase_realtime` publication, and carries historical broad grants (including `GRANT ALL ON TABLE public.rlg_businesses TO anon`). Its presence is **not proof that it is safe to restore wholesale**, nor evidence it includes every full-platform prerequisite or recent RLS rules.

A new **read-only** baseline inspector, `tests/db/inspect-history-baseline.sh`, checks those archived prerequisites and flags public grants. It **has not been run on the Mac**; it does not change any database. The next true full-history acceptance requires provisioning a *new, disposable Supabase-compatible* environment, independently reviewing the snapshot/role grants, restoring a faithful baseline if authorized, and then applying all eight migrations. Do not run the snapshot directly on the existing local `auth-stack`, any hosted DB, or production; no `supabase db reset` or `supabase db push` on persistent projects.

Run the safe read-only preflight after fetching latest PR head:

```bash
bash tests/db/inspect-history-baseline.sh
echo "Baseline inspection exit: $?"
```

**Gate result:** historical migration replay **BLOCKED: pre-migration baseline absent**, not a completed eight-migration pass. Existing separate local minimal-fixture QR HTTP E2E **PASS** is unaffected. GitHub Actions CI remains a distinct unverified failed gate.


## December 19 — archived baseline inspection PASSED (read-only)

User Mac fetched and detached-checkout `c1b3321`, ran `bash tests/db/inspect-history-baseline.sh`, and reported **exit code 0**. The read-only script found the archived table definitions `rlg_businesses`, `drivers`, and `business_actions` in `supabase/schema-snapshots/20260819145556_remote_schema.sql`. It also flagged Supabase-managed `supabase_vault` and `pg_stat_statements` extensions, `supabase_realtime` publication dependency, and broad historical public-table permissions. No database queries or writes occurred.

**Interpretation:** baseline discovery and inventory is **PASS**, but snapshot restorability, security equivalence, and all-eight migration replay are **NOT VERIFIED**. The original pristine PostgreSQL attempt failed at migration 1/8 because pre-existing `rlg_businesses` was absent; that remains the historical replay gate. The archived snapshot must not be run against existing auth-stack or hosted databases, especially without reviewing historical grants. Continue with a separate, disposable Supabase-compatible bootstrap and audit of grants and RLS; do not mask issues with synthetic replacements.
