# Rider Local Guide — HTTP QR journey integration gate

**Status as of 2026-12-18:** readiness and test harness **prepared, NOT PASSED**. No real QR scan has been executed against a working isolated HTTPS Supabase preview. Driver-facing distribution remains blocked.

## Verified existing infrastructure (read only)

- GitHub PR #10 head before this test addition: `f162ac417a752e237b1b831a9bfe48e4ff1ed376`. A Vercel preview for that SHA is **READY** at `trip-worth-1zum3wp5e-wagner-desirs-projects.vercel.app`; its Vercel project has SSO protection for previews. **READY means deployment, not HTTP or DB acceptance.**
- Vercel project environment keys returned (values not decrypted): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, both targeted to production and preview. No branch-scoped QA override or `RLG_PREVIEW_SUPABASE_REF`, `RLG_PRODUCTION_SUPABASE_REF`, `RLG_ENVIRONMENT`, `RLG_PLACEMENT_SIGNING_KEY`, `RLG_PLACEMENT_QA_RUN_ID`, `RLG_INTERNAL_USERNAME`, `RLG_INTERNAL_PASSWORD` was identified.
- Queried all three connected Supabase account project inventories: the Rider Local Guide project `rodtivwdexjxkdgjgpbl` is ACTIVE_HEALTHY, but no separate Rider Local Guide preview project was identified. **DO NOT use the main project or another product's database** for the test.
- GitHub Actions run `50366981080` at `f162ac4` reports **failure** for `build-and-test` (job `155383569283`); connector returned no steps/logs. Local Mac tests and build had passed, but CI outcome is a separate open issue.
- Code enforces preview-only QR endpoints, a distinct Supabase project reference, server-only hashed QR lookup, signed 15-minute HttpOnly cookie, current-assignment revalidation on outbound click, QA-only persisted event, and a hardened operator route. Those source-level protections are **not proof of remote end-to-end behavior**.

## New real HTTP smoke harness

`tests/http/rlg-qr-preview-smoke.mjs` is an opt-in Node 22+ test. It deliberately refuses to run until the operator attests that isolated DB and access authorization are in place. It refuses known production/default domains, remote plaintext HTTP, missing QR token and unsuitable business slugs. It **does not** contact Supabase directly and cannot verify database records or HTTP auth by itself.

Only after the isolated project, migrations, driver QA fixture, operator access, signed secrets and protected HTTPS preview are independently verified:

1. Supply a valid, **privately issued** one-time QR token for an authorized QA driver and a known catalog slug (for example `the-compere-touch`). Never commit or print raw tokens, signing keys or service role credentials.
2. In your own authorized terminal, set:
   - `RLG_QA_BASE_URL`: the dedicated authenticated HTTPS preview origin, ending with `/`. Do not use a production or main-branch alias.
   - `RLG_QA_TOKEN`: the securely issued raw token; treat as a secret.
   - `RLG_QA_BUSINESS_SLUG`: the known listed business slug.
   - `RLG_QA_PREVIEW_DB_VERIFIED=yes` and `RLG_QA_OPERATOR_APPROVED=yes`: only after independent checks, **not** to bypass the checks.
3. Execute `node tests/http/rlg-qr-preview-smoke.mjs`. It asserts invalid token -> 404, unknown business -> 404, approved token -> 303 /miami with Secure HttpOnly Lax cookie, signed-cookie outbound business action -> 307 redirect to catalog-approved HTTPS destination despite forged `driver` and `url` query values.
4. With authorized access, independently query the **isolated** database for one QA raw-scan and deduplicated business-action event, both `is_qa=true`, correct placement/assignment/driver, no financial ledger or rewards. Repeated requests should remain idempotent. Revocation and reassignment must deny stale proof despite cookie. Check expired cookie, invalid/forged signed proof, and unauthorized operator access with separate case-specific tests.
5. Use Vercel's approved authenticated preview access; do **not** disable SSO or leak bypass tokens into scripts/logs. The simple HTTP script does not implement Vercel authentication, so an SSO-blocked run is **not** a QR failure and **not** a pass; use a properly authenticated test mechanism for protected previews.

## Release acceptance

- All historical Supabase migrations replayed against truly isolated Supabase-compatible database, not just the minimal local fixture.
- Independent RLS, function privileges, authenticated internal operator, invalid/duplicate/revoked/expired/reassigned proof and no-payments checks pass.
- Real authenticated HTTPS QR journey reaches approved landing page and persists QA scan/action events in isolated DB; recorded evidence identifies commit, environment, test run and timestamps without exposing raw token or PII.
- CI failure reconciled; supply run logs. Production dependency audit was clean on Mac at `f162ac4`, but development/build supply-chain findings remain to triage.
- Separate user authorization for any paid hosted project, environment writes, deploy changes, recruiting or live driver QR distribution.

**Fail-closed decision until these are complete: DRAFT / NO-GO.**


## December 18 — local negative-path HTTP preflight added (not executed)

A second script, `tests/http/run-local-negative-http-qa.sh`, starts an already-built Next.js application **only on 127.0.0.1** with all Supabase configuration and placement secrets deliberately cleared, preview features disabled, and internal operator credentials blank. It then uses real HTTP requests to check:

- `/p/<invalid token>` -> HTTP 404 with **no** placement cookie;
- `/internal/placements` -> 503 due to disabled internal operator access;
- `/internal/api/placements` -> 503 due to disabled internal operator access;
- `/go/<unknown-business>` -> HTTP 404, never an open redirect.

Afterward it kills the local Next process and removes its temporary log. This tests the **negative, fail-closed route behavior only**; it **cannot** show that a valid QR token generates a verified click, and it cannot check persisted database rows. The test must be executed on the user's Mac; no execution result is claimed yet.

To run from the independent PR #10 QA worktree after syncing the latest Git SHA:

```bash
npm ci
npm run build
bash tests/http/run-local-negative-http-qa.sh
echo "Local HTTP exit: $?"
```

Never place private tokens in console logs or use the primary Supabase project for positive tests. The existing PR-branch Vercel preview is SSO-protected. Missing QA-specific preview environment settings and a truly isolated Supabase project remain the **positive-path** blocker. Do not modify those or purchase infrastructure without separate approval. CI job `155383569283` returned no steps; fetching logs returned a 404 BlobNotFound, so CI failure cause remains unknown.


## December 18 — negative-path loopback HTTP acceptance: PASS (user Mac evidence)

The user fetched and switched their detached QA worktree to `48d6150`, then executed `npm ci`, `npm run build`, and `bash tests/http/run-local-negative-http-qa.sh` on macOS with Colima available. User-supplied terminal results:

- `npm run build`: 15/15 test files, 77/77 tests passed, ESLint 0 errors/3 warnings, Next.js 16.5.3 compiled and generated 19/19 pages.
- `/p/not-a-real-qr-token-000000000000000000`: HTTP **404**; no denied QR cookie.
- `/internal/placements`: HTTP **503** with intentionally absent operator credentials.
- `/internal/api/placements`: HTTP **503** with intentionally absent operator credentials.
- `/go/__does-not-exist__`: HTTP **404** (no open redirect).
- Runner reported `[LOCAL HTTP] PASS loopback HTTP negative preflight; no QA database or real attribution tested`, and user explicitly confirmed **exit code 0**.

**Interpretation:** This demonstrates real Next.js loopback HTTP fail-closed behavior with database access deliberately disabled. It does not validate valid placement token issuance, current assignment lookup, signed cookie handling against actual persistence, duplicate event idempotency, revocation after reassignment, full migrations, operator Basic authentication, SSO/HTTPS, or an isolated preview Supabase deployment. All positive-path gates remain blocked until truly isolated compatible PostgREST/DB infrastructure is verified. Keep PR #10 draft and no live passenger QR or driver payouts.
