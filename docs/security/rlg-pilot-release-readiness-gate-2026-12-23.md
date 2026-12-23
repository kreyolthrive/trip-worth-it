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
