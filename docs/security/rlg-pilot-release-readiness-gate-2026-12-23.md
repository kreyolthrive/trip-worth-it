# Rider Local Guide — Founding pilot release-readiness gate

**Date:** 2026-12-23. **Status:** draft PR #11, unmerged. **Target:** five founding drivers and ten vetted businesses, Miami-Dade and Broward only.

## Owner-verified foundation

At `6ac386c`, the owner verified 135/135 unit tests (33 files), TypeScript and Next.js build, zero ESLint errors (two existing image warnings), and the complete disposable local PostgreSQL/PostgREST/Next HTTP workflow. The local sequence included intake dedupe/quota, reviewed and rejected merchant audits, synthetic actor membership revocation, independent publication evidence, QR scanning, signed attribution, driver reassignment and revocation. Disposable Docker infrastructure was removed. **No real hosted Auth session, hosted database or live passenger was tested.**

The owner ran `npm audit --omit=dev`: zero reported production dependency vulnerabilities. The all-dependency audit listed **17 advisories**, including two critical and four high findings affecting development/build tools. The findings require controlled lockfile remediation and CI review; do not automatically apply speculative dependency upgrades to production.

## New offline release report

`node scripts/pilot-release-readiness.mjs` emits a JSON report without fetching or modifying hosted services. It confirms repository-local prerequisites (npm lockfile, isolated read-only identity probe, documented local SQL boundary and versioned migration files) and identifies the six critical external evidence gates:

1. Genuine provider-issued operator sessions and MFA/session revocation verified.
2. Protected, hosted preview memberships, PostgreSQL privileges and RLS independently verified.
3. Complete historical migration replay from clean, isolated database.
4. Independent security and release signoff.
5. Safe removable driver display, consent, real-device QR usability and incident procedures.
6. Remediation or documented acceptance of development dependency advisories.

The report is **always NO-GO**, regardless of local pass results. An independently approved release process must be built separately; no environment variable, command-line flag, or edited checklist can grant production permission. Current check is a *coverage aid*, not certification.

## Safe next work

- Connect or explicitly select an isolated Supabase preview project (not production) and verify its project ref, database state, ownership and billing exposure before any hosted action. The Supabase connector in this session did not expose an eligible linked account, so live database security status remains unverified.
- Reconcile actual historical migrations and privilege lineage without changing hosted database permissions. Once a clean replay succeeds in disposable storage, inspect `pg_roles`, RLS policies, default privileges, `SECURITY DEFINER` functions, and exposed views.
- For actual human operators, use provider-issued tokens verified server-side and a protected membership record with active role rechecks; require independent reviewer versus approver.
- Audit the npm dependency graph using the owner's full advisory report. Upgrade on a separate draft security branch, preserve `package-lock.json`, run `npm ci`, `npm run build`, `npm audit --omit=dev`, `npm audit` and the local HTTP journey before merging. Do not add a competing `pnpm-lock.yaml` without an approved package-manager migration.

## Acceptance commands

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
node scripts/pilot-release-readiness.mjs
npm run build
bash tests/http/run-local-postgrest-e2e.sh
npm audit --omit=dev
npm audit
```

Expected for the new changes: **136 unit tests across 34 files**, if no other commits are added. The preflight should print `"release": "NO-GO"`; the prior synthetic HTTP integration should still pass. The user Mac has **not** verified these new commits. All merchant approvals, real driver rewards, commercial billing and passenger QR distribution remain disabled.

## Mac owner verification at fc58d50 — preflight and E2E pass, unit suite under contention

The owner ran `node scripts/pilot-release-readiness.mjs` on `fc58d50`. All six repository-local checks passed and the output remained **NO-GO**, with six independently required release-evidence items unverified. The disposable PostgreSQL/PostgREST/Next.js HTTP integration passed completely, including reviewer identity/membership revocation, audit, merchant publication, deduplication, QR attribution, reassignment and revocation.

The `npm run build` run did NOT pass: Vitest reported **124 passed and 12 failed across 34 files**, with most failures at the default five-second per-test timeout and extreme transform/import durations (over 250/300 seconds total). An isolated reviewer test also reported 403 instead of 409 during that overloaded run; its behavior should be retested after resource isolation rather than assumed a source-code regression. Because tests failed, lint and Next.js compilation were not executed on this commit.

The next draft config change sets `fileParallelism: false` and `maxWorkers: 2` to avoid resource contention during concurrent Next imports and mocked module/environment setup. This changes **test scheduling only**, not acceptance assertions or production code. It must be rerun on the owner's Mac; do not mark the 136-test build accepted until all tests, lint and Next build pass. The full HTTP journey is already accepted at the previous commit. No hosted changes.

## Owner Mac acceptance at 6c731bf — clean full build

The owner executed `npm run build` on `6c731bf` after the Vitest scheduling and `spawnSync` environment-type corrections. Results: **136/136 Vitest tests across 34 files**, ESLint **zero errors** (two known `<img>` performance warnings), successful Next.js 16.5.3 compile, TypeScript pass, and 18/18 static pages generated. The preview-only read-only `/internal/api/operator-session` route appears in the dynamic route manifest.

The prior `fc58d50` disposable PostgreSQL/PostgREST/Next.js integration fully passed and was not repeated after these test-only changes. The offline readiness report still distinguishes repository-local gates from unverified external evidence and retains `release: NO-GO`.

**Accepted:** stable local test/build gate at `6c731bf`. **Not accepted:** real Supabase Auth provider, hosted RLS/role membership, full migration replay, independent security signoff, live driver vehicle QR deployment or payouts. An untracked `pnpm-lock.yaml` remains in the owner checkout; the repository uses `package-lock.json` for npm. Do not merge or deploy without separate authorization.
