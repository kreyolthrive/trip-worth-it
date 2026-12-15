# RLG Vehicle Placement & Security Candidate

Status: draft implementation candidate; migrations are not applied to any hosted database.

## Baseline and integration decision

The repository default branch is `main`. PR #6 is based on main and carries the regional catalog/pilot separation work. PR #7 is also based on main and carries feedback/ambassador/payment foundations. PR #8 is stacked on PR #7 and repairs its preview build. The previous integration branch is 56 commits ahead of main and matches the PR #6 head; it does not contain PR #7/#8. PR #7/#8 and the PR #6 integration branch have diverged. This candidate therefore branches from `integration/rlg-pr6-pr7-preview-dec14` to preserve the public catalog and pilot work without rewriting or merging PR #6–#8. It does not claim to include PR #7/#8 code; integration must reconcile those separately, especially `app/miami/page.tsx`, `proxy.ts`, and the authentication contract.

## Proposed attribution model

`QR token -> SHA-256 token hash -> vehicle placement -> time-valid assignment -> driver -> campaign_code`.

Tokens are generated from 32 random bytes. Only hashes are persisted. The application must resolve token hashes on the server and never accept a driver slug as attribution authority. Assignment rows preserve history; a unique partial index limits each placement to one active assignment, and a trigger serializes assignment changes and rejects overlapping validity windows.

Event types are deliberately limited to `raw_scan`, `qualified_visit`, `listing_view`, and `business_action_click`. There is no purchase or physical-visit conversion event. The application must attach the assignment resolved at event time and a unique idempotency key. QA events require both `is_qa=true` and `test_run_id`; reporting queries must filter `is_qa=false`.

## Database security

The new authority tables are RLS-enabled and server-only (service_role). Browser clients receive no table privileges. The public listing view requires an approved evidence row and an active business record. Legacy `is_verified` alone is insufficient. The four existing records are unchanged and remain absent from this view until approved evidence is inserted by an authorized reviewer.

The eight previously identified trigger functions receive an explicit `search_path=public,pg_temp` using ALTER FUNCTION, preserving their bodies. The migration does not remove indexes or modify existing table grants/policies. A broader 22-table least-privilege matrix remains a separate review item: table-by-table authenticated driver and merchant ownership policies cannot safely be inferred from the current auth identity model, so no blanket policies are added.

## Monetization guard

The current reconciliation function can capture qualified-lead monetization events and process them into transactions, commissions, and driver reward ledgers. The free pilot must not create these records. Recommended live action is to disable the cron job only after owner approval. This candidate intentionally does not alter the cron job or its function. A safe guard requires a reviewed pilot-mode configuration and explicit server/database enforcement before any future worker execution; do not treat empty tables as proof that the worker is inert.

## Preview and CI

Required Preview variables: `SUPABASE_URL` for the RLG project, `SUPABASE_SERVICE_ROLE_KEY` for that project, `NEXT_PUBLIC_SITE_URL` set to the exact Preview origin, `RLG_PROOF_SIGNING_KEY` (random high entropy), and Preview-only `RLG_INTERNAL_USERNAME`/`RLG_INTERNAL_PASSWORD` if internal reports are enabled. No values are embedded in source. No Vercel settings were changed.

The previous GitHub Actions failure had no runner steps and its job log was unavailable, so the cause remains unproven. A Vercel Preview build is not CI recovery. CI must execute successfully on the candidate before acceptance.

## Known implementation limits

This commit establishes schema and tested pure security primitives. It does not yet replace the legacy `/d/[driverSlug]` route, implement the database-backed token resolution/event APIs, bind listing views and business-action links to a signed placement proof, or add live database RLS cross-tenant tests. These remain required before formal acceptance testing. The static regional catalog in PR #6 must be separately gated using the approved verification view; the view alone does not automatically alter the existing hard-coded catalog.

## Test evidence

Automated tests are authored in `lib/rlgPlacement.test.ts`. They have not been executed in this connector-only environment because no repository checkout/runtime was available. No local lint, typecheck, unit test, build, Preview QR test, or independent database readback was performed. No QA rows were written to the live database.
