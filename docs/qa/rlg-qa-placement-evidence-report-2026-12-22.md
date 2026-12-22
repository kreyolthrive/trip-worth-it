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
