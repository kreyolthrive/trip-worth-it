# Synthetic application-to-approved-listing QA journey (2026-12-22)

## Previously accepted baseline

Owner ran `npm run build` at `285dc94`: **100/100 tests**, 0 lint errors, successful Next.js build and 18/18 static pages. The loopback HTTP report/access and public intake rejection smoke checks also passed. These results apply only to earlier code, not the changes described below.

## Draft changes for the next acceptance gate

The disposable local PostgreSQL fixture now has a `business_intake_leads` table with server-only permissions, status `new` / `reviewed` / `rejected`, and a reviewer-managed `reviewed_business_id` foreign key. These changes live only in `tests/db/rlg-pr10-local-fixture.sql`, **not a hosted Supabase schema migration**.

The isolated Next.js app `/api/business-intake` supports the existing opt-in `RLG_LOCAL_POSTGREST_QA` adapter when the PostgREST URL is strictly `127.0.0.1`, the service key matches `RLG_LOCAL_POSTGREST_KEY` and the process is not hosted. Normal hosted routes retain their original `/rest/v1` API path. Two new route tests protect that separation.

The disposable HTTP integration `tests/http/run-local-postgrest-e2e.sh` now begins with two synthetic active drivers, **no merchant record** and **no published merchant**, rather than a preapproved listing. The journey script `tests/http/rlg-local-postgrest-journey.mjs` performs:

1. Public synthetic application `POST /api/business-intake` and HTTP 202 acknowledgment with no contact information returned.
2. Verify exactly one stored private intake, `status=new`, and consent.
3. Confirm no directory listing and no approved merchant view result were created by the application.
4. Privileged reviewer creates a *synthetic* curated listing, links the application through `reviewed_business_id`, and marks it `reviewed`.
5. Confirm that this curation and review **still do not publish** the listing.
6. Reviewer separately records approved verification evidence. Only then does the latest-review publication view expose the listing and the passenger directory display the approved partner label.
7. Continue previously implemented QR scan, business click, approval withdrawal, reapproval, driver assignment and revocation tests.

All fixtures and identities are synthetic. The reviewer action is a **test-only direct service-role PostgREST operation**, not an implemented, authorized production merchant review workflow. No real merchant is onboarded by this test.

The runner refuses inherited hosted credentials, Next.js `.env` files, remote Docker endpoints, and hosted Supabase project refs. Docker containers, network, local ports and temporary files are removed after the test.

## Acceptance and remaining issues

**Not yet executed by the owner Mac on this revision.** Next: run `npm run build`, then `bash tests/http/run-local-postgrest-e2e.sh` from the isolated clean QA checkout with the local Docker daemon active. New unit-suite count is expected to be **104 tests in 26 test files**. If an assertion or fixture fails, preserve output and do not treat the path as verified.

Passing this fixture does *not* establish full historical migration replay, production RLS/GRANT remediation, SSO, rate limiting, actual owner identity verification, public security approval, or live QR reward eligibility. Production remains **NO-GO** and PR #11 remains draft.
