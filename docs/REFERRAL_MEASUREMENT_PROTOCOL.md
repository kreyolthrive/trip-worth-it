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
