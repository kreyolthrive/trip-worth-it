# Rider Local Guide - Verified QR reporting QA baseline (2026-12-22)

## Owner-verified build at d08dade

Owner Mac output confirms **22 of 22 test files and 92 of 92 tests passed**, zero ESLint errors (two pre-existing mobile image warnings), Next.js 16.5.3 TypeScript and production build success, and 18 of 18 static pages generated. The previous static page count was 19; `/internal/pilot-metrics` is now dynamic, **not removed**.

## Current draft work - NOT YET MAC-VERIFIED

The new internal `/internal/qa-placement-evidence` report reads QA-only `rlg_placement_events` from the dedicated preview Supabase project, protected by the existing `/internal` middleware. It is disabled outside `RLG_ENVIRONMENT=preview` and rejects production, missing credentials and wrong preview project host.

The report intentionally counts only `is_qa=true` events with a test-run ID, event types `raw_scan` or `business_action_click`, and displays only aggregate numbers from the latest 200 records. It is labeled **test diagnostics only** and is NOT evidence of real passenger acquisition, authentic on-vehicle display, validated sales or driver rewards. It does not query client-supplied legacy `pilot_events`. New unit tests cover summaries and environment/report boundary source checks.

**Next gate:** owner Mac runs `npm run build`, then disposable local HTTP QA before treating this as accepted. Estimated new total: **97 tests across 24 test files**. No production deployment, schema mutation, payment/earnings activation, or permission change has been made.

**Release: NO-GO.** The independently reviewed least-privilege migration and full historical replay remain unresolved. Driver/business recruitment can continue separately from real in-car code deployment.

## Owner Mac QA report at a033ef4: 96/97 tests, one assertion-only failure

User Mac ran `npm run build` against `a033ef4`. Vitest discovered 24 files / 97 tests: **96 passed, 1 failed**. The sole failed assertion required a contiguous `"not a measure of real passengers"` substring in `app/internal/qa-placement-evidence/page.tsx`; JSX source inserted a newline between `not` and `a measure`. All 3 aggregation unit tests and the preview-only boundary test passed. Since test execution failed, lint, TypeScript and Next.js build did **not** run on this revision.

Commit `4791685` updates the source-inspection test to normalize whitespace before checking the existing disclosure (without removing or weakening it). **Follow-up 97/97 result is pending.** The previous accepted clean full build is still `d08dade` (92/92 tests), not `a033ef4`.

## Owner Mac complete build at 918ee19 — PASSED

The owner executed `npm run build` from clean detached checkout at `918ee19` on December 22, 2026. **24/24 Vitest files and 97/97 tests passed**. ESLint reported **0 errors / 2 existing mobile `<img>` optimization warnings**. TypeScript and Next.js 16.5.3 build passed; **18/18 static pages** generated. The new dynamic `/internal/qa-placement-evidence` route appears in the route manifest.

**Accepted**: local build + unit/static regression suite. **Not accepted yet**: authenticated/unauthenticated real HTTP access, hosted preview Supabase linkage, real passenger data or release signoff.

A further draft test file `app/internal/qa-placement-access.test.ts` now tests `proxy.ts`'s `/internal` matcher and fail-closed behavior when operator credentials are missing, wrong, or valid. The new tests have **not yet been run on the owner's Mac**. Expected next count: **100 tests in 25 files**. This is a code-level HTTP-proxy boundary test, **not** a deployed HTTPS endpoint test.

## Owner Mac full build at 187ee0b — accepted

The owner reported a clean `npm run build` at `187ee0b` on December 22: 25/25 test files, 100/100 tests passed, zero ESLint errors (two existing mobile image warnings), TypeScript and Next.js production build succeeded, 18/18 static pages generated. The `/internal/qa-placement-evidence` route is present as dynamic.

## Follow-up real HTTP test — pending execution

New draft `tests/http/run-local-qa-report-access.sh` runs a production-built Next.js server bound to `127.0.0.1`, with temporary synthetic operator credentials. It tests real HTTP anonymous denial (401), wrong-password denial (401), and authorized report rendering with a safe unavailable message when isolated-preview database config is missing. The runner refuses inherited hosted environment variables and local Next.js dotenv files and cleans up the local server. No cloud database is contacted or changed. It is **not yet independently executed on the owner's Mac**.

After fetching this draft branch and running `npm run build`, execute `bash tests/http/run-local-qa-report-access.sh` only from an isolated checkout without `.env*` files. Do **not** treat this as complete hosted SSO/RLS or active passenger QR security acceptance.

## Owner Mac loopback HTTP verification at 9aa38db — PASS

Owner Mac reports `npm run build` passed **100/100 tests across 25 files**, TypeScript/build passed, no lint errors (two known image warnings), and `bash tests/http/run-local-qa-report-access.sh` passed all initial checks: anonymous 401, wrong password 401, authorized report safe unavailable without a preview database, no credentials printed or hosted data contacted. These results are scoped to loopback only.

## Added next unverified HTTP tests

The same loopback runner now checks public `/api/business-intake` with entirely synthetic data, exercising invalid JSON (400), unsupported content type (415), oversized body (413), unsafe URL (400), missing consent (400), and valid submission with no database configured (503 with no contact information echoed). **The extended runner has not yet been executed by owner.** This is not rate limiting, CAPTCHA, duplicate detection, or database persistence verification. Production remains untouched.
