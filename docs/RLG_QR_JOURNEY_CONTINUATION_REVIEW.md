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


## Independent QR Attribution Security and Verification Review — December 15, 2026 (continuation)

**Scope:** This is a source review plus read-only inspection of existing Rider Local Guide Supabase and GitHub Actions. Not a passed security assessment, production acceptance, or successful migration replay.

### Current GitHub state

- PR #9 remains draft and unmerged at `1bbab054d9b653e5037c6233c2db457aafe39b4a`; PR #10 remains draft, stacked on PR #9.
- PR #10 now has tests for raw scan deduplication and route-level mocked behavior (QR redirect, revoked attribution, forged `driver` query, missing cookie, unknown business, and QA operator isolation); contract tests cover server-side DB checks.
- GitHub Actions run `49668928086` failed with job `152987520310` and **no recorded steps or logs**. No passing CI evidence. The environment executing this review cannot resolve github.com for git clone, and does not have the repository's Next/Vitest dependencies; `npm ci`, `npm test`, `npm run lint`, `npx tsc --noEmit`, and `npm run build` are **not demonstrated passing**. Do not claim runtime tests passed.

### Database isolation blocker (measured cost, no charge accepted)

- Read-only inspection of main project `rodtivwdexjxkdgjgpbl` confirms `drivers` and `rlg_businesses` columns and migration history ending `20260823153000`. Neither new placement migration is applied; there are **zero** Supabase development branches.
- A proposed isolated branch `rlg-pr10-qa-20261215` requires cost confirmation. Supabase quoted **$0.01344 per hour**. The user has **not** explicitly agreed to this paid rate; no cost confirmation or branch creation took place. The established Rider Local Guide main project was not modified.
- An isolated Postgres runtime, Docker daemon, CLI, or source checkout with package dependencies is not available in this session. Therefore migration compilation, trigger execution, event persistence, and the following lifecycle assertions remain **unexecuted**.

### QA migration acceptance matrix (to run only on isolated preview)

| Scenario | Required outcome |
| --- | --- |
| Issue QA token to approved, active driver | Unique hashed token, one active placement and assignment; no clear token in database |
| Issue to inactive/unknown driver | Reject atomically, no placement or audit entry |
| Replay an issuance request UUID | Reject, no second placement or assignment |
| Reassign to a different active driver | Close old assignment once; new active assignment; prior signed proof invalid on revalidation |
| Overlapping assignments | Reject by overlap trigger and active unique index |
| Revoke active placement | Close current assignment, revoke placement, preserve earlier assignment and event history |
| Replay revoke/reassign | Reject; no modified audit history |
| Attempt to alter closed assignment | Reject by immutable-history trigger |
| Attempt event INSERT against revoked/ended assignment | Reject by DB guard, including concurrent revoke |
| Attempt event UPDATE/DELETE | Reject: evidence is append-only |
| Duplicate scan within five-minute QA bucket | Exactly one raw-scan row per placement/assignment/bucket; **not** per passenger |
| Duplicate signed-proof business action | Exactly one action row for identical proof + business; differing valid contexts yield distinct rows |
| Client-supplied driver query | No verified attribution, paid conversion, commission, or reward |
| Public/anon DB access to placement tables | Denied by grants + RLS |
| QA records in production revenue reports | Excluded |
| Business outbound redirect after assignment revoked | Free navigation still works, but no verified event persisted |
| Signed proof tampering and expiry | Rejected before event attribution |

The **above are required tests, not passed results**.

### Security findings

**S1 (closed in source, verification pending):** Preview service-role access now refuses the known main project reference explicitly, as well as non-preview deployments and mismatched preview/production refs. Main project remains untouched.

**S2 (closed in source, verification pending):** QA event insertion uses locked placement, assignment, and driver rows before accepting evidence, reducing a concurrent revoke/insert race. Postgres locking and full migration-chain execution must be tested on a real disposable DB.

**S3 (closed in source, verification pending):** The server uses only opaque hashes to look up QR tokens. Browser-supplied `driver` parameters cannot become verified attribution in the new preview route.

**S4 (closed in source, verification pending):** Five-minute QR scan dedupe and signed-visit business-action dedupe use DB-unique keys. This limits repeated requests, but one QR can be scanned by multiple passengers and should **not** be represented as unique visitors.

**S5 (pending, high):** The authorized operator interface uses HTTP Basic credentials and a common environment-derived actor. Replace with named SSO/RBAC and per-action approvals before field placement or commercially consequential use. Preserve origin and CSRF protections.

**S6 (pending, high):** The public listing remains curated/hardcoded in `/miami`. Verified publication evidence and business source reconciliation do not yet drive every displayed listing. Do not assert that all catalog listings meet the new database publication gate.

**S7 (pending, high):** No real unique-passenger / qualified-visit verifier exists. A click or scan is not a confirmed lead, a sale, or a driver reward; revenue and rewards remain disabled.

**S8 (pending, medium):** Signed proof is a 15-minute bearer correlation cookie. Its possession does not establish physical vehicle presence. It must not be exposed in URLs or logs. HTTP-only, Secure, SameSite, no-referrer are enabled for the preview journey.

**S9 (pending, high):** No end-to-end database test or CI run has passed. Do not merge PR #9 or #10, deploy, or distribute pilot QR stickers until migrations, RLS, historical-event preservation, scanning, attribution revocation, and duplicate events are verified on an isolated preview.

**Release disposition:** **NO GO**. No hosted Supabase writes, payment, payout, production configuration, merge, or deployment in this continuation.


### Final source-check checkpoint — 2026-12-15

- Corrected the `/go/[businessSlug]` event-key import and required a signed proof cookie before invoking revalidation. This preserves free outbound browsing without granting verification to unsigned traffic.
- Preview placement resolution now requires `metadata.qa_only === true`; the `/p/[token]` route uses stable five-minute scan keys and outbound business events use signed-cookie-and-business-specific idempotency keys.
- A hard-coded main Rider Local Guide project exclusion was added to the preview database guard (`rodtivwdexjxkdgjgpbl`). This is defense-in-depth, not a replacement for separately managed environment secrets.
- Added mocked route tests: `app/p/[token]/route.test.ts`, `app/go/[businessSlug]/route.test.ts`, and `app/internal/api/placements/route.test.ts`. Expanded Vitest route discovery. These test suites **have not run** because GitHub Actions jobs return failed with `steps:null`, and this local runtime lacks a checkout/dependencies and cannot reach GitHub.
- A read-only source consistency check inspected 12 relevant files and passed **18 of 18 authored assertions** for expected security controls. This is static verification only, not an executed test suite, compilation, SQL parser validation or independent penetration test.
- Supabase required cost confirmation before creating isolated QA branch. Quoted compute cost: **$0.01344/hour**. No user approval of that rate, no cost confirmation, no branch creation, and no migrations or QA data writes.
- To finish acceptance: first approve the billed isolated Supabase branch; then replay migration chain on the new project ref, run the issuance/replacement/revoke/historical-evidence matrix and concurrency checks, and run working CI build, lint, typecheck and route tests. Do not run migrations on current main project.

**Independent release review: NO-GO** until above acceptance gates pass. The code review does not approve production use of Basic operator authentication, paid placement, rewards or commissions.


## Local PostgreSQL QA preflight — source inspection (December 15, 2026)

Scope: read-only review of PR #10 stacked on PR #9; no migration or tests executed against a database.

- Branch confirmed as `feat/rlg-qr-journey-continuation-20261215` (head as reviewed: `9e82ed89a339395e41d5fe030f466e129e1bd954`). The repository contains `supabase/migrations/20261215160000_rlg_vehicle_placement_security.sql` and `supabase/migrations/20261215171000_rlg_vehicle_placement_admin_qa.sql` plus Vitest tests in `lib/` and `app/`.
- `npm test` maps to `vitest run --config vitest.config.ts`, `npm run lint` to ESLint, `npm run build` chains tests, lint, and Next build. `vitest.config.ts` discovers `lib/**/*.test.ts` and `app/**/*.test.ts`.
- **Migrations cannot start from an empty PostgreSQL database alone:** PR #9 has foreign keys into `public.drivers` and `public.rlg_businesses`; PR #10 calls eight pre-existing `rlg_*` trigger functions and relies on `gen_random_uuid()`. A local replay must reconstruct the original schema and ordered August monetization migrations first (or use a verified sanitized schema export).
- `supabase/schema-snapshots/20260819145556_remote_schema.sql` references the `extensions` and `vault` schemas, `pg_stat_statements`, `pgcrypto`, `supabase_vault`, `uuid-ossp`, owner `postgres`, and role grants. A bare official PostgreSQL container is **not equivalent** to the Supabase environment; use a local Supabase-compatible stack or a carefully documented minimal dependency fixture for isolated trigger tests.
- Operator RPC `rlg_admin_qa_placement` uses `SECURITY DEFINER` and has `PUBLIC/anon/authenticated` EXECUTE revoked, with `service_role` allowed. Test actual ACLs. The QA event guard must reject impersonated driver, ended assignment and revoked placement. Event evidence is append-only. No raw QR secret should appear in storage.
- Migration risks to test: overlapping validity-window trigger on closing/replacing assignments, deferred/cross-session concurrency, rerunning an operator request key, duplicate event `on_conflict=idempotency_key`, the one-active-assignment uniqueness constraint, and snapshot/publication view authorization.
- This execution container has `node` and `git`, but **no `psql`, `initdb`, `pg_ctl`, `docker`, `supabase` CLI, or checkout/dependencies**. `git ls-remote` fails DNS for github.com. Thus no local DB was created here; none of the SQL/runtime checks can be represented as passed. The user's own Mac/Colima/Docker environment is a viable next execution target only after it is available to the testing process.
- **Recommended sequence:** (1) verify isolated local Docker/Postgres/Supabase tooling, (2) replay base schema and August migrations in a disposable database, (3) replay PR #9 and #10 migrations with `ON_ERROR_STOP`, (4) synthesize two QA drivers and one business, (5) execute issuance/replacement/revoke/duplicate/concurrency transactions using separate SQL connections, (6) verify historic assignment immutability and RLS/grants, (7) run Vitest/lint/typecheck/build and HTTP QR journey against test-only environment, (8) record SQLSTATE, row counts, and CI logs. Stop on any P0.
- Production project `rodtivwdexjxkdgjgpbl` must not be used as the local database or test reference. Keep all PRs draft and retain existing audit evidence.

**Status: PREPARED, NOT EXECUTED / NO-GO.** No Supabase Pro upgrade, migrations, live DB writes, merge, deployment or payouts.


## December 17 — disposable local QA harness iteration

Code changes are confined to the existing PR #10 feature branch; no Supabase project, production database, payments or deployments were touched.

### Added test artifacts
- `tests/db/rlg-pr10-local-fixture.sql`: deliberately **minimal** and disposable Postgres base tables, RLS roles, and preexisting trigger function stubs. This is NOT a substitute for the actual historical Supabase migration chain.
- `tests/db/rlg-pr10-lifecycle.sql`: asserts hashed-token issuance, replay rejection, inactive-driver rejection, authenticated event insertion, duplicate event idempotency, event immutability, reassignment/historical preservation, stale authority rejection, revocation and public role grants. Assertions run inside an intentional rollback.
- `tests/db/run-pr10-local-qa.sh`: local Docker/Postgres 17 runner, isolated container with no published ports or runtime network, psql `ON_ERROR_STOP=1`, exit cleanup; simultaneous duplicate-token issuance and replace/revoke assertions. Explicitly refuses a remote Docker host/context.
- `tests/db/README.md`: operational instructions, coverage, limitations, and acceptance conditions.

### Migration fix identified during static review
The original PR #9 event trigger (`rlg_validate_placement_event`) locks assignment before placement; the new QA event validation locks placement before assignment. Leaving both active risks lock-order deadlocks against concurrent operator actions. The second migration now drops the old trigger/function before installing the replacement. The operator RPC also ensures assignment closure occurs strictly after its start timestamp, including rapid local test operations.

### Execution and verification evidence
- GitHub PR #10 head includes the new artifacts; two SQL migrations remain committed, unapplied.
- The current execution container has `node` and `git`, but no `psql`, PostgreSQL daemon, Docker or Supabase local stack. A read-only apt package index refresh also did not complete, and GitHub shell clone still fails DNS resolution. Hence **the harness was authored, not executed**. No SQL parser acceptance, actual concurrency result, successful migrations, passing lint, typecheck, Vitest, or HTTP E2E can be claimed.
- Verification before release must include (1) run the harness on a local Docker-equipped environment, (2) replay the full August migrations on a separate Supabase-compatible local stack, (3) execute application-level test suites and end-to-end HTTP redirects against the test database, (4) inspect public ACL/RLS and a revoked assignment under concurrent traffic.
- `rlg-pr10-qa-20261215` was not provisioned in Supabase (Pro-only branching); this work introduces no charge.
- **NO-GO:** no merge or deployment, no production schema changes, no payouts, no paid conversion from scans or clicks.


## December 17 — first real local PostgreSQL executions

User provided actual Mac/Colima Docker 29.2.1 logs from detached worktree `03842b6`. This is independent, user-executed local evidence:

1. Run `rlg-pr10-local-1797528844-187`: local fixture completed; first migration failed with PostgreSQL syntax error "mismatched parentheses" in `rlg_guard_vehicle_assignment_history`, exit code **3**. Docker cleanup verified empty `docker ps -a --filter "name=rlg-pr10-local"`. Corrected only the extra `)` in the first migration in commit `8884e566`.
2. Next run `rlg-pr10-local-1797529259-1497`: the worktree stayed on old `03842b6`, since `git fetch` failed DNS resolution of github.com; `git switch --detach FETCH_HEAD` then failed (no FETCH_HEAD). Local test exited **2** while applying fixture because Postgres was shutting down. Likely readiness race: official Postgres image uses a temporary bootstrap postmaster and then restarts into final server; `pg_isready` can see temporary server before shutdown. The Docker cleanup again removed the QA container.
3. Commit `6042756d` hardens runner readiness: require the official image's final initialization log marker plus a successful real `select 1`. The user's network DNS issue means local worktree may need a guarded temporary local patch until fetching GitHub works.

No lifecycle/concurrency test has passed yet. Hosted Supabase remains unchanged and PR #10 remains draft/unmerged. **NO-GO**; do not infer release readiness from successful fixture creation.


## December 17 — local migration replay succeeds; lifecycle SQL variable ambiguity

Observed directly in the user's Mac/Colima PostgreSQL 17 logs from worktree `43f795b`:

- Docker final-server readiness check returned success.
- Minimal disposable fixture completed.
- Both placement migrations `20261215160000_rlg_vehicle_placement_security.sql` and `20261215171000_rlg_vehicle_placement_admin_qa.sql` executed to `COMMIT` successfully. These results apply **only to the minimal dependency fixture**, not historical Supabase migration compatibility.
- The lifecycle SQL test failed with SQLSTATE-style `column reference "placement_id" is ambiguous` in an assignment query inside its `DO` block; script exit code **3**. The repeated run had the same failure.
- The test runner removed its temporary QA container; `docker ps -a` filtered for QA showed no leftovers.

Correction: `tests/db/rlg-pr10-lifecycle.sql` now aliases `public.rlg_vehicle_assignments` to `a` in the affected checks and uses `a.placement_id=qa.placement_id`. GitHub commit `c1949b206f09cfd2a9a6727a4c34e8b39730ece6`.

**Not yet passed:** issuance assertions, deduplication, historical preservation, revoked event rejection, concurrency, full historical replay, HTTP QR journey, CI, or hosted Supabase compatibility. Preserve NO-GO and draft status.


## December 17 — local PostgreSQL minimal-fixture QA PASS (user-executed evidence)

User executed `bash tests/db/run-pr10-local-qa.sh` from detached PR #10 worktree at `d4ae624` with Colima and Docker Engine 29.2.1. The full terminal transcript was supplied in the conversation. This run achieved **exit code 0**:

- Final PostgreSQL server accepted SQL.
- Minimal test-only base fixture completed.
- Placement migrations `20261215160000_rlg_vehicle_placement_security.sql` and `20261215171000_rlg_vehicle_placement_admin_qa.sql` executed successfully through `COMMIT`.
- Lifecycle notices reported PASS for hashed-token/assignment issuance, duplicate request and inactive driver rejection, duplicate business-action idempotency and append-only evidence, reassignment and historical retention with stale-assignment event rejection, placement revocation and retained event history, and public role grants.
- Runner reported PASS for simultaneous duplicate-token issuance (one accepted) and concurrent replace/revoke (zero active assignments, placement revoked).
- Transactional lifecycle assertions concluded with deliberate `ROLLBACK`. The disposable Docker QA container was removed; subsequent filtered `docker ps -a` showed none remaining.

**Evidence limitation:** This is verified user-executed *minimal fixture* QA, not a complete historic-schema migration replay, independently run test here, full Supabase authorization behavior, PostgREST/HTTP integration, production security approval, CI pass, or payment/reward eligibility. Re-run and preserve the full logs after any material migration changes. PR #10 remains **DRAFT / NO-GO** for release. No production, hosted Supabase, deployment, merge or payments were changed.


## December 18 — application QA, 77 Vitest passes and one type-check failure

User Mac run from PR #10 checkout `b68cafc`:

- `npm test`: **15/15 test files and 77/77 tests passed**, including route tests.
- `npm run lint`: succeeded with **0 errors / 3 warnings** (one unused function and two Next.js `img` optimization warnings).
- `npx tsc --noEmit`: failed with TS2554 in `app/internal/api/placements/route.test.ts:59` because the test passed a `NextRequest` to a now-zero-argument `GET()` handler.
- `npm run build`: Vitest and lint phases passed, Next 16.3.2 compiled successfully, then failed at the same TypeScript error during type checking. **No passing complete build is claimed.**
- Earlier install output reported 21 dependency vulnerabilities (1 low, 11 moderate, 6 high, 3 critical) for all dependencies. The run shows `npm audit --omit=dev` as a command but does not include its completed report; production dependency vulnerability severity is therefore **not established** from that command.

Corrective draft commit `dba153c` updates the test to invoke `GET()`, aligned with the endpoint. Rerun TypeScript and complete build before field-testing QR codes. Technical blockers remain: full historical schema, isolated HTTP/Supabase integration, dependency vulnerability triage and platform-compliant removable displays. Pilot recruitment terms remain proposals only, no payments or live QR distribution authorized.


## December 18 — application test, TypeScript and production build success (Mac evidence)

User ran the checks on detached PR #10 worktree at `9a37b0d` and supplied terminal output:
- `npx tsc --noEmit`: reported **TypeScript exit: 0**.
- `npm run build`: passed 15/15 Vitest suites and 77/77 tests, ESLint completed with 0 errors and 3 warnings (unused `getBusinessActionType`, two `img` optimization warnings); Next.js 16.3.2 compiled successfully, finished TypeScript, collected page data, generated 19/19 static pages and finalized optimization. The transcript does not include a separately printed build exit code, but the command reached its successful completion output with no reported error.
- Dynamic routes included `/p/[token]`, `/go/[businessSlug]` and `/internal/api/placements`.
- The user previously demonstrated minimal local PostgreSQL fixture lifecycle/concurrency tests passing; those remain distinct from full historical schema and hosted Supabase verification.
- `npm audit --omit=dev` was shown as a queued command but **no audit report or audit exit code** was included; production dependency vulnerabilities require separate review. Earlier `npm ci` reported 21 total vulnerabilities.

**Outstanding before real-driver QR distribution:** full historical migration replay, isolated production-like HTTPS/PostgREST integration, permissions and authentication verification, revocation/expiration tests against persisted QA events, assessment of dependency audit, and signed-off removable display safety and driver recruitment. PR remains draft; production unchanged.


## December 18 — production dependency audit: SECURITY NO-GO

User ran `npm audit --omit=dev` at PR #10 worktree and supplied report and exit code **1**:

| Dependency | npm severity | Reported issue |
| --- | --- | --- |
| `next@16.3.2` | critical | Multiple Next.js advisories including unauthenticated RCE, image-optimization and cache/info-disclosure cases; npm audit reports remediation needs an upgrade outside the exact `16.3.2` range. |
| `sharp` | high | libheif / librsvg vulnerability reports |
| `source-map-js` | high | indexed source-map offsets causing event-loop DoS |
| `baseline-browser-mapping` | moderate | malformed input causing process termination |
| nested `semver` under sharp | moderate | RegExp denial of service |

A clean build at `9a37b0d` **does not override this security gate**. Both `package.json` and the committed `package-lock.json` must be updated together; do not commit a manifest-only change that breaks `npm ci`. The audited `Next.js 16.3.2` is a pinned vulnerable production dependency. The public Next.js release list identifies `16.5.3` as the current stable release on December 18; evaluate that version plus matching `eslint-config-next@16.5.3`, then `npm audit fix` (without `--force`) on the isolated QA worktree. Preserve the lockfile and review changes, then rerun `npm ci`, `npm audit --omit=dev`, `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`. Do not automatically suppress high/critical advisories.

**Status:** Security NO-GO, no third-party driver passenger QR launch, production deployment, remote database migration, or payouts. This entry records findings and required remediation; it does **not** claim any package upgrade is committed, tested, or deployed.


## December 18 — patched Next.js local build passes; two production advisories remain

Observed from user Mac QA worktree (uncommitted `package.json` + `package-lock.json` local changes): Node `v22.19.0`, npm `10.9.3`; installed `next@16.5.3` and `eslint-config-next@16.5.3`. `npm ci` exit 0, `npx tsc --noEmit` exit 0, `npm run build` exit 0, including **77/77 Vitest tests**, lint with **0 errors/3 warnings**, and Next.js page generation **19/19**. This upgrade **is only local**, and was not yet committed to the remote PR branch. `npm audit fix` failed with an npm resolver error `Cannot read properties of null (reading 'edgesOut')` (npm 10.9.3); no forced repair was performed.

`npm audit --omit=dev` after local Next upgrade found **two production-tree vulnerabilities, exit 1**: `source-map-js` high (patched in 1.2.2), and `baseline-browser-mapping` moderate (patched in 2.11.0). Previously critical `next` and high `sharp` absent from this production-only report. npm still reported **19 total vulnerabilities including dev dependencies**; these must not be conflated with production-only count. Recommend local targeted transitive upgrades/overrides, regenerate and verify lockfile, rerun `npm ci`, production audit, tests/typecheck/build, review diffs, then commit/push separately when authorized. No release/hosted or driver field-test greenlight.


## December 18 — clean production dependency audit after local overrides (user-executed)

Observed Mac terminal evidence on a detached PR #10 worktree:

- Installed `next@16.5.3` and `eslint-config-next@16.5.3`; `package.json` overrides pin `source-map-js@1.2.2` and `baseline-browser-mapping@2.11.0` (both shown by `npm ls`).
- `npm audit --omit=dev`: **found 0 vulnerabilities, exit 0**.
- `npm ci` succeeded, then 15/15 Vitest files and **77/77 tests** passed. `npx tsc --noEmit` completed without reported errors; `npm run build` completed with **exit 0**, Next 16.5.3 compiled and generated 19/19 pages; ESLint finished with 0 errors/3 warnings.
- General `npm ci` reported **17 vulnerabilities across all dependencies including development-only tooling** (1 low, 10 moderate, 4 high, 2 critical). These findings must still be evaluated; do not equate production-only zero findings with zero risk from build tooling.
- Local `git diff --stat`: modified **`package.json` and `package-lock.json`** (8 and 552 changed lines respectively); **not yet committed/pushed** to PR #10. User should preserve these two exact tested files together and push from detached HEAD to the PR branch only after confirming expected remote HEAD and preserving the changes. Do not regenerate lockfile independently from the tested package state.
- Full historical migration replay, hosted/HTTPS proof validation, complete operator auth checks, field placement safety, production access and real-driver pilot remain **NO-GO**.

This is user-reported execution evidence; no hosted deployment or remote dependency commit is claimed here.
