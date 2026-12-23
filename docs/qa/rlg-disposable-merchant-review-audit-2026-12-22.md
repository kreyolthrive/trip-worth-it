# Rider Local Guide — Local QA audited merchant review acceptance

**Date:** December 22, 2026. **Status:** Draft PR #11, unmerged. Production NO-GO.

## Accepted previous milestone

Owner Mac completed build at `54c518c`: **109/109 tests across 27 files**, TypeScript/Next build successful, 0 lint errors with 2 existing optimization warnings. The isolated PostgreSQL + PostgREST + Next.js integration passed, including the new `/internal/pilot-operations` queue, access denials, private application display, reviewed merchant status, QR scan, click, business revocation, reassignment, and cleanup. All data was synthetic.

## New implementation (pending owner verification)

A QA-only `/internal/pilot-review-qa` form and `POST /internal/api/business-reviews` now allow an authenticated **local loopback QA operator** to mark an existing `new` synthetic application as `reviewed` (with a vetted QA business ID) or `rejected` with a mandatory reason. The endpoint rejects hosted/production URLs, mismatched Origin, non-JSON and oversized submissions, invalid IDs/reasons and repeat decisions. It can **never insert publication evidence or approve a merchant for passengers**.

The disposable `tests/db/rlg-pr10-local-fixture.sql` adds reason/actor fields and a trigger that writes one review-audit row in the same transaction as the intake status update, and refuses any second status transition. This is not a production migration, and the operator name is only the local test credential label—not SSO or identity proof.

The isolated HTTP journey now exercises rejected unauthenticated and cross-origin decisions, a successful reviewed decision, rejection of replay, one append-only audit row, and a second synthetic rejected application with its own single audit row and no publication. Previous QR/placement tests remain in the journey.

## Required verification

From clean local QA checkout, with Docker active and no Next.js dotenv files:

```bash
git status --short
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
npm run build
bash tests/http/run-local-postgrest-e2e.sh
```

Previous accepted count 109/27; newly added 4 API tests, 2 source-boundary tests, and 1 publication-contract test: expect **116 tests across 29 files**. The extra QA review screen and API route should appear as dynamic in Next.js build output. These changes have **not yet been independently built or integrated on owner Mac**.

## Explicit limits

No live applications, hosted Supabase access, data schema migration, publication, Stripe, driver rewards or real passenger QR deployment was authorized or performed. The real operator review workflow still needs SSO/RBAC, stronger CSRF controls, rate limiting, durable reviewer identity, finalized audit design, least-privilege DB access, and real-device verification.

## Owner Mac acceptance attempt at 8e3a4ee (December 22)

Owner Mac ran `npm run build`: **113 passed, 3 failed (116 total, 29 files)**. The failures were confined to `app/internal/api/business-reviews/route.test.ts`; same-origin requests returned HTTP 403 instead of reaching validation/recording, because the handler compared the Origin header to `request.nextUrl.origin`, which can be normalized differently in the test harness. Lint and Next build did not run after Vitest failed.

The owner also ran the disposable E2E directly. PostgreSQL fixture and migrations applied, application submission and private operations access passed. The run stopped on a cross-origin reviewer POST: **HTTP 404 rather than the expected 403**. Since Next.js can reject cross-origin requests before executing the route, the test now accepts *only 403 or 404* **AND verifies the pending application and audit table were not changed**. This is an explicit security-state assertion, not blanket acceptance of 404.

Draft corrections:
- `app/internal/api/business-reviews/route.ts` now compares submitted Origin with `new URL(request.url).origin`, while preserving the same-origin requirement and all other validations.
- `tests/http/rlg-local-postgrest-journey.mjs` checks 403/404 plus unchanged application and zero audit records.
- Source contract tests updated for the revised check and rejection semantics.

**These new commits have not been rerun on the owner Mac yet**. Build and E2E remain pending; do not mark the audited review workflow accepted or production ready. No hosted changes were made.

## Second owner test at 6fd4934 and next isolated test correction

Owner ran `npm run build` at `6fd4934`. The same three route unit tests returned 403 rather than the expected 400, 200 and 409; **113/116 passed**, so lint/build did not execute. The attached E2E transcript ends immediately after running `bash tests/http/run-local-postgrest-e2e.sh`; its final outcome is unknown and must not be assumed.

The implementation still enforces a same-origin check. Investigation isolated a mismatch in the fabricated `NextRequest` test helper: the origin was hardcoded instead of based on its effective `req.url`, and browser fetch-site metadata was not explicitly represented. The updated test helper now derives the normal origin from `new URL(req.url).origin`, keeps a separate explicitly cross-site adversarial origin, and sets `sec-fetch-site` to `same-origin` or `cross-site` accordingly. The route's same-origin and remote-host restrictions are unchanged. The new tests have **not yet been run on the owner Mac**.

Retest from the clean isolated checkout with `npm run test -- app/internal/api/business-reviews/route.test.ts` first, then `npm run build`, then `bash tests/http/run-local-postgrest-e2e.sh`. If the focused test still returns 403, do not weaken auth: inspect the constructed request URL/header values and server response in the local harness before further edits. No hosted work or release authorization.

## Owner Mac at caac44c — 116/116 tests pass, HTTP review still denied

Owner completed `npm run build`: **116/116 tests across 29 files**, 0 lint errors, 2 existing image warnings; TypeScript and Next build passed. In local Docker HTTP QA, anonymous reviewer 401 and cross-origin reviewer 403 with unchanged state passed. The expected authorized reviewer POST failed **403 rather than 200**. This is the only newly observed integration blocker; no full audited review or QR continuation was demonstrated on this run.

New draft changes compare an exact loopback `Host: 127.0.0.1:<port>` with `Origin: http://127.0.0.1:<port>` instead of relying on Next's rewritten request URL. The local fixture now supplies the Host and Origin headers explicitly and the source-contract test checks both and the cross-site rejection. The route still requires disposable loopback PostgREST config, authenticated `/internal` proxy, and rejects cross-site requests.

**This revision has not yet been built or E2E-verified by owner Mac.** A successful review is not presumed. Retest `npm run build` and then `bash tests/http/run-local-postgrest-e2e.sh`. Do not merge or deploy; hosted privilege and release gate remain NO-GO.

## Owner Mac final local acceptance at 3729bf0 — PASSED

The owner executed `npm run build` on the detached checkout at `3729bf0`. **116/116 Vitest tests passed across 29 files**, including all four focused business-review tests. ESLint reported zero errors and two preexisting mobile-image warnings. TypeScript and Next.js compiled successfully and generated 18/18 static pages; the merchant review API and local QA review screen both appear in the dynamic route manifest.

The same checkout completed `bash tests/http/run-local-postgrest-e2e.sh` successfully with disposable PostgreSQL 17, PostgREST and local Next.js. Independently observed:
- Anonymous operator 401, invalid operator 401; authorized operations 200.
- Public synthetic intake 202, private review queue displays pending status without owner contact details.
- Anonymous review POST 401; cross-origin review POST 403 and **no mutation**.
- Authorized reviewer POST 200, replay 409, **one atomic review audit record**.
- Separate rejection POST 200, **one rejection audit record**, no listing created.
- Approval evidence separately unlocks listing publication; the review itself does not automatically approve it.
- QR scan 303, secure signed HttpOnly cookie, scan and outbound deduplication, merchant withdrawal/reapproval, driver reassignment, stale proof rejection and placement revocation all passed.
- Disposable processes, Docker containers and network were removed after the run.

**Milestone accepted:** complete synthetic application-to-review-to-publication-to-QR journey with audited review and rejection in the isolated local environment.

**Not accepted:** production/hosted migration replay, SSO/RBAC, least-privilege permissions, rate limits, real merchant consent and identity verification, real vehicle display testing, monetary rewards/commissions, live passenger QR launch. PR #11 remains draft, NO-GO for production.

## Next practical pilot-readiness gate

Before processing 10 actual business applications: harden duplicate public intake and abuse rate limits; design real authenticated reviewer identity and least-privilege permissions; verify a clean migration replay on an isolated database. Before recruiting drivers into physical deployment, confirm safe removable display, driver consent and pilot terms and independent QR security approval. Recruitment interest collection may proceed separately without implying enrollment or payouts.
