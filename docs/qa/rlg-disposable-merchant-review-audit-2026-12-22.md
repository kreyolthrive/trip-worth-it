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
