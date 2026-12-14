# Rider Local Guide — referral evidence and merchant proof

## What is actually observed

1. A driver-specific link can use `/miami?driver=<driver-slug>`. The driver parameter is **self-reported URL context**, not proof of a physical QR scan or verified ride.
2. `/miami` has browser-side page and category analytics, but ad blockers, reloads and browser exits can affect counts. These are not guaranteed.
3. Merchants' website CTAs now use `/go/<catalog-slug>?driver=<driver-slug>`. The destination is resolved **only** from the server-side approved directory catalog, avoiding open redirects.
4. The server attempts to write a `pilot_events` record (`event_type=cta_click`, `metadata.source=server_redirect`) before redirecting to the merchant site. Only stored events carrying a valid HMAC proof issued by `/go` appear in `/internal/referral-proof`. Set the private `RLG_PROOF_SIGNING_KEY` secret (at least 32 characters) on the server for proof issuance and verification; if it is not configured, the evidence report fails closed. A storage outage does not block navigation but means the event is NOT in the proof report.
5. The private report covers a rolling 30 days and at most 1,000 recent CTA rows. This is **not** an all-time total, not necessarily unique people and not a confirmed arrival or purchase.
6. User-submitted lead requests are separate from link clicks. No claim of a booked appointment, sale, payment or collected revenue is permissible without merchant confirmation.

## Reporting boundaries

The HMAC demonstrates that our server generated a redirect event and that its recorded fields have not been trivially forged through public analytics. It does **not** prove a human tapped, a merchant page loaded, a driver was physically present, or a sale occurred. A bot can request the public redirect; assess automated traffic before using counts externally. Do not combine browser CTA counts with signed outbound requests.

## Before showing figures to businesses

- Confirm Supabase server credentials, `pilot_events` table, `RLG_PROOF_SIGNING_KEY`, and internal-report authorization.
- Generate a real test visit with `?driver=<known test slug>`, open an external business link, and confirm an event is persisted with `source=server_redirect`.
- Mark test traffic and **exclude it from merchant-facing proof**; use a dedicated test environment for dry runs if possible.
- Verify numbers independently against SQL and compare with the private report. Check filters, caps, device retries and crawler activity.
- Do not treat browser `cta_click` requests as first-party server redirects; never add them together. Retain timestamps and provenance.
- Record the merchant's approved conversion confirmation via a separate opt-in process, without exposing customer PII in outreach materials.
- Provide a dated report noting observation windows, event definitions, sample sizes, uncertainty and any storage outages.

## Remaining limits

Public analytics ingestion can be automated/botted; no rate-limiting, verified driver identity, deduplication, cross-device identity, bot classification or merchant-confirmed conversion proof has been independently established. The old `/internal/pilot-metrics` CTR should **not** be used as a conversion rate because raw event counts do not share a verified denominator. Deploy only after CI, auth and abuse-resistance gates are green.

## Automated release gate — December 2026

The Vercel build now runs `npm run test && npm run lint && next build` and fails on errors. `lib/referralJourney.test.ts` verifies regional eligibility, redirects, signed request creation, and mock database failures. `lib/trackingRoutes.test.ts` checks the event-API response contract, and `lib/referralEvidence.test.ts` verifies that forged, replayed, preview and QA events cannot appear as merchant proof. **Mock tests are not evidence of actual deployed database persistence.**

The event store now refuses local JSON fallback; a return value of `ok: true` for `/api/local-discovery/events` requires a confirmed Supabase insertion. A merchant-facing signed referral requires production `RLG_PROOF_SIGNING_KEY`, a production-tagged event, matching HMAC, and durable readback.

### Real database verification (not performed yet)

1. Identify the actual Rider Local Guide Supabase project and confirm its credentials and `pilot_events` table. **Do not use BizSproutAI or MotiveCrewAI project databases.**
2. Use a separate test/preview database or explicit QA isolation with authorization. Set a preview-only `RLG_PROOF_SIGNING_KEY` of at least 32 characters. Never print service keys or proof keys.
3. With authorized credentials available locally and a protected preview URL, set `RLG_E2E_ALLOW_WRITE=true`, `RLG_E2E_TARGET=preview`, `RLG_E2E_BASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `RLG_PROOF_SIGNING_KEY`, then run `node scripts/verify-rider-referral.mjs`. This creates and removes exactly one labeled QA referral record; production event totals must exclude it.
4. Verify HTTP 307 to the approved business website, a real `pilot_events` row with matching driver/business and signed proof, correctly tagged `environment=preview`, and successful QA cleanup. Capture a dated outcome without secrets or personal data.
5. For merchant-ready evidence, repeat with non-test traffic **after** security review and production approval, and cross-check signed records against the protected proof report. A persisted outbound request is still not a verified booking.

### Unresolved infrastructure

- The two connected Supabase accounts expose BizSproutAI Production and motivecrew-validation only, not a Rider Local Guide project. No database readback was possible through the connected resources.
- GitHub Actions workflow runs were failing before runner steps started; determine repository account billing/Actions availability before requiring that check. The Vercel build enforces tests/lint in the interim.
- Vercel project environment inventory showed only `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`; `RLG_PROOF_SIGNING_KEY` must be configured securely before signed production proof is possible.
- Production remains unchanged until these gates pass.
