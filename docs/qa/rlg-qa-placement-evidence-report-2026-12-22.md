# Rider Local Guide - Verified QR reporting QA baseline (2026-12-22)

## Owner-verified build at d08dade

Owner Mac output confirms **22 of 22 test files and 92 of 92 tests passed**, zero ESLint errors (two pre-existing mobile image warnings), Next.js 16.5.3 TypeScript and production build success, and 18 of 18 static pages generated. The previous static page count was 19; `/internal/pilot-metrics` is now dynamic, **not removed**.

## Current draft work - NOT YET MAC-VERIFIED

The new internal `/internal/qa-placement-evidence` report reads QA-only `rlg_placement_events` from the dedicated preview Supabase project, protected by the existing `/internal` middleware. It is disabled outside `RLG_ENVIRONMENT=preview` and rejects production, missing credentials and wrong preview project host.

The report intentionally counts only `is_qa=true` events with a test-run ID, event types `raw_scan` or `business_action_click`, and displays only aggregate numbers from the latest 200 records. It is labeled **test diagnostics only** and is NOT evidence of real passenger acquisition, authentic on-vehicle display, validated sales or driver rewards. It does not query client-supplied legacy `pilot_events`. New unit tests cover summaries and environment/report boundary source checks.

**Next gate:** owner Mac runs `npm run build`, then disposable local HTTP QA before treating this as accepted. Estimated new total: **97 tests across 24 test files**. No production deployment, schema mutation, payment/earnings activation, or permission change has been made.

**Release: NO-GO.** The independently reviewed least-privilege migration and full historical replay remain unresolved. Driver/business recruitment can continue separately from real in-car code deployment.
