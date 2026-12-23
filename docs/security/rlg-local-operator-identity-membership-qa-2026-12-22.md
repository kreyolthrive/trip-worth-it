# Rider Local Guide — Operator identity and membership QA gate

**Date:** December 22, 2026. **Status:** Draft-only isolated QA implementation, Mac acceptance pending. **Release:** NO-GO.

## Accepted predecessor

At `cfd053a`, owner Mac verified 122/122 automated tests, the restricted `rlg_qa_auditor` SQL boundary, all private merchant review/duplicate/quota controls, and the complete passenger QR attribution journey. That was *not* individual operator identity verification.

## This iteration's implementation

- `lib/rlgLocalOperatorAssertion.ts` verifies a short-lived HMAC-signed *synthetic* QA assertion; it checks signature, issuer, audience, UUID actor ID, issued/expiry timestamps and a short validity window. This token is generated only by a disposable test harness and is **not a Supabase Auth or SSO identity**.
- The disposable fixture creates `rlg_operator_memberships(operator_id, role, active)` as a protected service-role-only table. `anon`, `authenticated` and `rlg_qa_auditor` have no membership-table rights.
- `POST /internal/api/business-reviews` still requires the local Basic-auth proxy and loopback-only runtime, *plus* the signed synthetic actor assertion. It looks up active `reviewer` membership on every decision, ignores any caller-provided role, and writes the stable actor UUID to `reviewer_id`.
- The intake UPDATE trigger checks that the referenced `reviewer_id` is still an active reviewer *inside the same transaction*, then inserts an append-only audit row with that UUID. This closes a membership-revocation race between the HTTP lookup and the persisted decision in isolated QA.
- The manual browser review form is disabled until real session-based operator sign-in is integrated. No browser-accessible service-role secret or test assertion issuer is introduced.
- The isolated HTTP suite now checks forged/expired assertions, wrong-role and revoked identities, review success, exactly one identity-linked audit, duplicate replay rejection and rejected-application audit, while retaining the full QR journey.

## Why this is not a real identity system yet

Basic auth and a harness-signed UUID only simulate a trusted identity provider. They do not establish a human user's identity or session lifecycle. For actual business onboarding, integrate a real IdP (e.g. Supabase Auth): validate each session server-side against the provider, enforce MFA/expiry, associate an immutable provider subject with memberships, recheck membership on every write, require a separate approver, and validate hosted RLS, migrations, privilege grants, session revocation and CSRF controls. No production authentication was enabled here.

## Owner verification

From clean checkout, Docker running:

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
npm run build
bash tests/http/run-local-postgrest-e2e.sh
```

Expect **128 tests across 31 test files** (prior 122/30; 2 new API tests, 3 assertion tests, 1 boundary contract test) and a passing HTTP E2E with explicit identity/role/revocation checks. These results are **not yet verified**. If failure, inspect before advancing. PR remains draft and unmerged, and no hosted database was modified.

## Owner acceptance attempt — build passed, reviewer PATCH blocked

At `781d924` the owner Mac passed `node --check`, **128/128 Vitest tests across 31 files**, lint (zero errors, two preexisting `<img>` warnings), TypeScript and Next.js build. The disposable HTTP integration passed anonymized intake, dedupe/quota, unauthorized and cross-origin denials, forged/expired assertion rejection, auditor-role rejection, and revoked membership rejection. The test then stopped because authorized reviewer POST returned **HTTP 409 instead of 200**.

The fixture explicitly granted service_role column-level UPDATE on `status`, `reviewed_business_id`, `reviewer_id` and `review_reason`, but the API additionally patches `reviewed_by`. That column was omitted from the grant during the identity iteration, resulting in a likely PostgREST permission rejection. Draft fix restores precisely that column to the **service_role-only** UPDATE grant, while leaving all `anon`, `authenticated` and auditor grants unchanged. The E2E runner now checks all five reviewer PATCH column privileges under `service_role` before booting Next, and a source guard protects the grant.

**Not yet independently retested:** owner must rerun build and disposable HTTP integration. Do not claim full identity-linked decision audit, merchant publication, or QR continuation acceptance on this attempted run. Hosted authentication and migration replay remain NO-GO.

## Owner Mac acceptance at 40528e1 — PASSED

Owner reran `npm run build` and `bash tests/http/run-local-postgrest-e2e.sh` on `40528e1`. **128/128 Vitest tests across 31 files passed**, zero lint errors with two known nonblocking image optimization warnings, TypeScript/Next build success and 18 static pages. The disposable Postgres 17/PostgREST/Next.js test replay succeeded with explicit five-column reviewer UPDATE grant preflight.

The HTTP test demonstrated rejection of forged and expired assertions, auditor-role and revoked-member denials, authorized reviewer HTTP 200, duplicate review HTTP 409, identity-linked review and rejection audit records, independent approval-before-publication, QR scan/click signing and deduplication, merchant review withdrawal/reapproval, stale attribution denial after reassignment, and revocation. Disposable containers, network and processes cleaned up.

**Accepted:** synthetic signed operator assertion + protected reviewer membership + UUID-linked audit in isolated local QA. **Not accepted:** real human SSO sessions, fresh hosted authorization membership and RLS, full historical migration replay, independent production security signoff, real passengers/driver payout. PR #11 stays draft and production NO-GO.
