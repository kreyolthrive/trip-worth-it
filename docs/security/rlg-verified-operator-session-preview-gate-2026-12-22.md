# Rider Local Guide — Verified Human Session Gate (Draft)

**Date:** December 22, 2026. **Status:** read-only preview adapter committed; mocked Auth tests only; not deployed. **Production:** NO-GO.

## Accepted local baseline

Owner Mac accepted `40528e1`: 128/128 tests, 31 files, complete disposable application-to-QR HTTP acceptance. Synthetic signed operator IDs, role revocation and UUID audit attribution worked using local PostgREST. **These are not human identities.**

## New real-identity preview probe

`GET /internal/api/operator-session` is a *read-only, disabled-by-default* identity verification gate. It is still protected by the existing `/internal` Basic-auth proxy, which is an additional temporary barrier and **not sufficient production authentication**.

The probe requires all of:
- `RLG_OPERATOR_SESSION_PROBE=ISOLATED_PREVIEW_READ_ONLY`;
- `VERCEL_ENV=preview` and `RLG_ENVIRONMENT=preview`;
- an explicitly configured 20-character preview Supabase project ref distinct from the production ref;
- `SUPABASE_URL=https://<preview-ref>.supabase.co`, server-side `RLG_PREVIEW_PUBLISHABLE_KEY`, and server-only `SUPABASE_SERVICE_ROLE_KEY`;
- the disposable local PostgREST flag must be absent.

It reads the request's `x-rlg-operator-access-token` header, sends the token server-to-server to `/auth/v1/user` with the preview publishable key, and accepts only the verified UUID returned by Supabase Auth. It then reads `rlg_operator_memberships` server-side and requires an active membership and a recognized role (auditor/reviewer/approver). Missing token, invalid Auth result, revoked membership, mismatched project, or storage failure denies access. The response includes a UUID and role, never applicant information. A response does **not** grant any write, reviewer decision or publication ability.

**No hosted activation was performed.** The current hosted preview schema may not contain `rlg_operator_memberships`; no migration or user provisioning has been applied. The endpoint is not a login screen, does not refresh sessions, and does not manage MFA. Existing local QA review code continues to rely on disposable synthetic assertions and remains disabled for hosted writes.

## Rollout requirements

1. Independently confirm the correct isolated preview project and a distinct production project reference; avoid using production data or service-role keys from a production project.
2. Replay the full historical schema safely and audit RLS, default privileges, exposed RPCs, `SECURITY DEFINER` functions and views before adding an authenticated membership table.
3. Introduce a dedicated reviewer membership model with immutable Supabase Auth user IDs, revocation controls, documented role administration, and reviewer/approver separation.
4. Set up MFA and session management on the preview provider; test expired/revoked sessions using real provider-issued tokens, plus owner approval of operator access assignments.
5. Only then consider a browser login flow and an appropriately scoped reviewer write API. Remove Basic auth after independently validating the replacement, not before.
6. The preview identity probe is intentionally read-only; its mocked tests do not satisfy real-provider end-to-end acceptance.

## Owner Mac build verification

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
npm run build
bash tests/http/run-local-postgrest-e2e.sh
```

Expected **135 tests across 33 files** (128 + 5 new route tests + 2 new source boundary tests). The existing local integration should remain unchanged. Real Supabase Auth verification remains **unverified** because the probe is disabled without an explicitly approved, populated isolated preview.

PR #11 stays draft and unmerged. No service billing, real merchant onboarding, public release or passenger QR deployment.

## Owner Mac acceptance on December 23, 2026 — local tests PASSED

At commit `6ac386c`, owner Mac ran `npm run build` and `bash tests/http/run-local-postgrest-e2e.sh`: **135/135 automated tests across 33 files passed**, TypeScript and Next.js build passed, zero ESLint errors (two pre-existing image optimization warnings), all 18 static routes generated. The new `/internal/api/operator-session` endpoint appears as a dynamic route. The disposable PostgreSQL 17/PostgREST/Next.js HTTP integration passed fully: least-privilege auditor grants, applicant duplicate/contact quota, reviewer authorization and identity-linked audit, separate publication evidence, signed QR attribution, driver reassignment, revocation, and isolated resource cleanup.

**Accepted:** disabled-by-default, read-only Supabase Auth preview adapter passed mocked Auth and membership tests; previous synthetic local business/QR path remains intact. **Not accepted:** real Supabase Auth provider or MFA session test, hosted preview membership table/RLS, historical migration replay, real operator login or any production permission. No hosted deployment occurred.

The owner also ran `npm audit --omit=dev` and obtained **0 reported production dependency vulnerabilities**. Full `npm audit` reported **17 total advisories: 1 low, 10 moderate, 4 high, 2 critical**, primarily development and build tooling. Triage and controlled lockfile updates remain a pre-release workstream; do not use blind `npm audit fix`. A local untracked `pnpm-lock.yaml` was observed in the user's checkout and should not be committed as part of npm-only changes without deliberate package-manager migration.

**Release remains NO-GO; PR #11 remains draft.**
