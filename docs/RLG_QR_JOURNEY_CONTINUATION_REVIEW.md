# RLG QR Journey Continuation — Review and Acceptance Blockers

**Status: NOT READY — implementation incomplete.** This document records a source-backed review of PR #9 and the PR #6 integration baseline. It is not evidence that the QR journey has been implemented or tested.

## Reviewed Git relationships

- `main`: `ba6e48284416faa0cf90e4d381e5b484353d6337`.
- PR #6 head / integration branch: `17a12423633e2f4a0d91311fcda4cdbf5a54f700`, 56 commits ahead of main.
- PR #7 head: `34776d71969f673201faad6c37ffb22f302c259f`, based on main.
- PR #8 head: `6096e4bba9bdf9905a6e31059428b5436d94df2e`, based on PR #7.
- PR #9 head: `1bbab054d9b653e5037c6233c2db457aafe39b4a`, four commits ahead of the PR #6 integration branch.
- All PRs #6–#9 remain open, unmerged, and draft at the time of this review.

This continuation branch is based on PR #9 head, not main, so the schema/helper foundation is preserved. It is intended to stack on PR #9. PR #7/#8 are deliberately not merged into this branch; PR #6/#7 integration remains a separate conflict-resolution task.

## Existing application behavior that must be replaced or integrated

1. `app/d/[driverSlug]/route.ts` accepts a path slug as the driver identity, posts a legacy `qr_scan` event, ignores persistence failure, and redirects to `/miami?driver=<slug>`. This is not proof of a vehicle placement or assignment.
2. `app/go/[businessSlug]/route.ts` accepts a browser-supplied `driver` query parameter, validates only its string format, then writes a legacy `pilot_events` row. Its own metadata marks `driver_source_verified: false`. Its existing HMAC proof is not bound to a placement or time-valid assignment.
3. `app/api/pilot-events/route.ts` accepts `driverSlug` from the request body and persists it. It is legacy telemetry, not authoritative placement attribution.
4. `app/api/discovery/recommendations/route.ts` accepts `driverSlug` in its body and uses it to resolve a driver for impression logging.
5. `components/BusinessActionTracker.tsx` obtains driver context from the URL or DOM data attributes. `components/TrackedOutboundLink.tsx` forwards the query parameter.
6. `app/api/local-discovery/events/route.ts` records general discovery events without placement proof.
7. `lib/miamiCatalog.ts` is a static catalog; the public page derives publication from static catalog data and `pilotStatus`. The recommendations API filters legacy `rlg_businesses.is_verified`, not the new evidence table.

These paths must not be treated as secure vehicle attribution until they use server-validated placement proof. A client-side driver slug, URL parameter, local-storage value, or event body is untrusted.

## PR #9 migration review findings

### Assignment history is not immutable yet

The migration's comment says historical rows are immutable, but the trigger only rejects overlapping validity windows. It does not prevent service-role updates to `placement_id`, `driver_id`, `vehicle_reference`, `approved_by`, `approval_reference`, `valid_from`, `created_at`, or metadata on an ended assignment. Add a database trigger that freezes identity and approval fields and permits only a narrowly defined one-way closure/transition. Do not grant browser roles access.

### Public view exposes every business column

`rlg_public_verified_businesses` is created as `select b.*` and granted to `anon` and `authenticated`. A `security_barrier` does not itself make a view use caller RLS semantics. Review the actual `rlg_businesses` columns and define an explicit public-safe projection. Use an appropriate invoker/owner security model and test anonymous access against the underlying table. Do not expose internal metadata, contact/financial fields, or unpublished state by accident.

### Evidence and authorization semantics are conflated

An approved evidence row alone is not a complete publication/partner/sponsorship workflow. The system must represent separately:
- database record exists;
- identity and source evidence reviewed/approved;
- public listing approved and active;
- merchant has authorized an RLG partnership;
- sponsored placement/offer separately approved, with dates and disclosure.

No evidence may be fabricated for the four existing records. Legacy `is_verified` must not automatically become approved evidence or partnership.

### Event taxonomy and integrity are incomplete

The current placement-event check allows only `raw_scan`, `qualified_visit`, `listing_view`, and `business_action_click`. The required taxonomy additionally includes `offer_claimed`, `redemption_verified`, `purchase_verified`, and `transaction_settled`. These later events must require independent evidence and must not be inferred from clicks. Public clients must never be allowed to assert redemption, purchase, or settlement.

The current schema's `occurred_at` default is not enough by itself: ingestion must omit client timestamps and use server/database time. Unique idempotency keys need defined scope, length/format validation, conflict semantics, and replay tests. Rate limiting must be enforced at an appropriate edge or durable server-side boundary; process-local memory alone is insufficient for serverless instances.

### Monetization has no fail-closed pilot guard

The migration does not guard financial tables or reconciliation. The existing reconciliation worker/cron must be treated as potentially active even if recent runs process zero items. A test migration must block merchant charges/subscriptions, commissions, driver rewards/payouts, and settlement processing at the database boundary, including service-role worker writes. The guard needs a safe, auditable emergency override model; default state must block. The live cron must remain untouched absent separate approval.

### Other migration risks to resolve before application

- Validate every referenced relation, column, function signature, and existing constraint against a dedicated RLG test database.
- Verify the assignment trigger's locking and time-window behavior under concurrent insert/update tests.
- Ensure revocation and assignment termination are atomic and do not rewrite historical attribution.
- Review all 22 existing public tables individually; do not infer a blanket driver/merchant RLS policy from an unverified auth identity mapping.
- Preserve existing primary keys, unique indexes, idempotency constraints, and append-only ledger semantics.
- Review execute grants on all security-definer and trigger functions. Trigger execution does not require granting public callers execute on trigger functions.

## Required target architecture

`opaque QR token -> SHA-256 hash lookup -> active vehicle placement -> time-valid approved assignment -> driver snapshot -> campaign`.

- Token issuance is operator-only and persists only the hash.
- QR resolution is server-only, rate-limited, rejects unknown/expired/revoked/suspended/unassigned tokens, writes `qr_scan_raw` idempotently, and redirects only to a fixed first-party destination.
- A short-lived, signed, HttpOnly, Secure, SameSite=Lax proof carries placement/assignment/driver/campaign identifiers across the guide. Server endpoints revalidate the assignment and proof; proof never trusts a browser-supplied driver identity.
- Discovery/listing/action events are written with server-derived attribution, server timestamps, idempotency, and explicit QA/test-run isolation.
- Event progression is evidence-specific. Scan is not qualified visit; listing view is not action; action is not offer redemption; redemption is not purchase; purchase is not settlement.
- QA events are identifiable and excluded from all pilot/business/driver metrics by database views or query contracts.
- Business actions use server-resolved catalog destinations. Redirect hosts are allowlisted; arbitrary destination URLs are rejected.
- The existing `/d/[driverSlug]` route must be deprecated or converted to a non-authoritative compatibility redirect that does not create attributed scan records.

## Database role matrix to implement and test

| Role | Permitted operations | Explicitly denied |
|---|---|---|
| `anon` | Read only explicitly projected, approved public listing view; submit bounded public discovery events only through server endpoints | Read/write placement tokens, assignments, driver identity, merchant records, evidence, event authority tables, financial tables |
| `authenticated` | Same public listing access; only future user-owned features after ownership model is proven | Cross-driver, cross-merchant, placement, evidence, and financial authority access |
| `service_role` | Server-only token resolution/issuance, validated event insertion, approved operator workflows | Must still be subject to database pilot-mode financial guard; should not rewrite assignment/event/ledger history |
| Operator workflow | Explicit, authenticated, audited issuance, assignment, verification, publication, partner and offer approval | No implicit approval based on seed data, URL parameters, or public user input |

This matrix is a target contract, not a claim that current policies implement it. Exact per-table policies depend on a tested auth/ownership model.

## PR integration plan

1. Keep this continuation stacked on PR #9 until its migration/helper design is corrected and the QR route/event APIs are implemented.
2. PR #6 contributes the Miami/Broward catalog, page, tracked links, outbound redirect, recommendation API, and CI workflow. Integrate the attribution proof into those existing routes rather than creating parallel event paths. Resolve catalog publication against the explicit verified/approved projection.
3. PR #7 contributes feedback, ambassador, Stripe test foundations, and financial ledger/settlement logic. It is based on main and conflicts are expected around `app/miami/page.tsx`, `proxy.ts`, and admin auth. Do not cherry-pick payment flows into the free-pilot path. The database guard must block all financial worker writes while pilot mode is enabled.
4. PR #8 is stacked on PR #7 and only repairs its build. Preserve its two changes when the PR #7 integration is reconciled.
5. Rebase/merge sequencing must be approved and reviewed separately. No existing PR is modified, retargeted, merged, or closed by this continuation.

## CI and environment evidence

- PR #9 GitHub Actions run: `49598312619`, job `152734292458`, conclusion `failure`.
- GitHub's job response contained no steps and `logs_url: null`. The run failed before any recorded step output; the cause is unproven. This is not evidence of a code-level test failure, nor proof of an account/billing cause.
- A Vercel bot comment records a Ready Preview deployment for PR #9 head. This does not establish QR behavior, database connectivity/isolation, or acceptance tests.
- No local repository checkout/runtime was available in this execution context. Therefore lint, typecheck, unit tests, production build, migration validation, DB authorization tests, and QR integration tests were not run here.
- No dedicated RLG Preview Supabase project credentials were available for this continuation. Existing production/preview Vercel environment variables were not read or changed. Do not use another product's Supabase project.
- No migration was applied, no DB rows were written, no cron was changed, no deployment was initiated, and no PR was merged.

## Acceptance evidence required before this can become READY

1. Dedicated RLG Preview Supabase project with verified project ref and least-privilege test credentials.
2. CI runner initialization restored with a job that records runner and step output.
3. Local/CI execution of lint, typecheck, unit tests, build, migration lint/apply/rollback or forward-only validation in disposable DB, and RLS adversarial tests.
4. End-to-end tests for valid/invalid/expired/revoked QR tokens; assignment change/revocation; signature tampering/expiry; redirect allowlist; attribution continuity; idempotent replay; rate limiting; QA exclusion; cross-driver and cross-merchant denial.
5. Database tests proving assignment history immutability, publication gating, and fail-closed financial guard against direct and reconciliation-worker writes.
6. Independent readback from the isolated Preview database confirming expected records and no Production target.
7. Vercel Preview env audit confirming all Supabase URL/ref and signing/internal credentials point only to the dedicated Preview environment.

**Current conclusion: NOT READY — implementation incomplete.** This review is a gap register and dependency contract only; it does not substitute for implementation or executable evidence.


## December 15 continuation — source-implemented placement journey, acceptance still withheld

### Authoritative read-only database evidence

The connected Rider Local Guide project `rodtivwdexjxkdgjgpbl` is active. Read-only `information_schema.columns` and `pg_class` queries confirm the existing `drivers`, `rlg_businesses`, and `pilot_events` tables and their RLS-enabled status. The new `rlg_vehicle_placements`, `rlg_vehicle_assignments`, and `rlg_placement_events` tables do **not** exist in this database. `list_migrations` reports through `20260823153000_rlg_stripe_settlement_control` only. **No migration has been applied.**

### Branch implementation

- `app/p/[token]/route.ts`: preview-only opaque QR route, server-side hashed token lookup and currently valid driver assignment, no driver slug in destination, 15-minute signed HttpOnly cookie with strict navigation privacy headers.
- `lib/rlgPlacementServer.ts`: server-only restricted table lookups, current active placement/assignment/driver checks on both initial QR resolution and later attribution proof use. A runtime environment gate requires a configured dedicated Supabase preview reference distinct from production; event writes require a QA-run UUID, cannot write in Vercel production, and mark events as QA.
- `app/go/[businessSlug]/route.ts`: revalidates current placement proof before preview `business_action_click` event ingestion. Retains open public catalog navigation but does not trust a `?driver=` query or issue legacy attribution proofs in placement preview. A click is not a sale or proof of website arrival.
- `app/d/[driverSlug]/route.ts`: old slug redirects remain navigable without emitting an authenticated scan or forwarding driver identity in placement preview. This is not a vehicle QR.
- `app/api/business-actions/route.ts`, `app/api/pilot-events/route.ts`: legacy public ingestion now returns preview-only non-recorded responses rather than invoking monetization-capable RPCs or creating untrusted driver referrals.
- `app/api/discovery/recommendations/route.ts`: retains public recommendations but skips legacy driver-linked impression writes during the placement preview.
- `lib/rlgPlacementIntegration.test.ts`: new static integration-contract tests; **authored but not demonstrated passing**. Original pure-helper tests remain. No Supabase preview runtime tests executed.

### Security and acceptance limitations

1. PR #9 migration must be corrected before preview application: immutable assignment history, public-safe listing evidence projection, complete event taxonomy, source constraints, SQL RLS/grants and publication semantics.
2. No independent isolated Rider Local Guide Supabase preview project or signing key has been verified. The connected `rodtivwdexjxkdgjgpbl` is the existing project and is not a disposable test environment.
3. The current signed cookie is a correlation/attribution proof, **not** evidence of unique visitor, real physical vehicle presence, a conversion, or a qualified reward. No payout or commission can be earned from scan/click.
4. Event insertion currently generates a fresh UUID per call; durable deduplication, replay handling, rate limiting, atomic assignment/event authority and QA exclusion from reports need verified database integration tests.
5. Driver-approved membership beyond `drivers.status='active'`, administrative placement issuance, revocation and reassignment, qualified-visit proof, placement publication gate and financial fail-closed DB controls remain outstanding.
6. Source-level checks do not substitute for passing CI, TypeScript/lint/build, route tests, security tests or full QA migration replay. No runtime tests have passed in this continuation.

**NO GO:** Keep PR #10 draft, stacked on PR #9. No merge, deployment, production settings, payments, payouts, or live Rider Local Guide database writes.
