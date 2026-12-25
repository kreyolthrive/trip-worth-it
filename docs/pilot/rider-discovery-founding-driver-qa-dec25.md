# Rider Local Guide — Founding driver QR discovery pilot (draft)

**Date:** December 25, 2026. **Scope:** Miami-Dade and Broward only. **Status:** Unmerged preview-only feature; public driver recruitment may continue, but no live QR launch or driver payouts approved.

## Objective

Rider Local Guide is a **ride-connected local discovery companion**, not an exhaustive directory. A rider voluntarily scans a passenger-facing removable QR display, explores a small number of places relevant to their selected mood and area, and can open a first-party tracked outbound link. No app download, account registration, Uber/Lyft data access, location permission, or purchase is required.

## Implemented on draft PR #11

- **New `/discover` page** with a compact rider-first mobile experience: headline "Your ride. Your next discovery.", user-selected Miami-Dade/Broward area, six mood choices, curated local places with descriptions and direct outbound links, and deterministic "Surprise me" rotation among eligible picks.
- **QR scan continuation:** only a verified, currently approved, preview-mode `/p/[token]` assignment redirects to `/discover` with its secure, expiring, HttpOnly proof cookie. The raw opaque QR token and any client-provided driver slug are not embedded in the redirect URL.
- **Recommendation selection:** deterministic editorial tags and existing vetted `getCuratedCatalog()` source; skip large landmarks and statewide services for the preview; cap to five picks. This is NOT ML, paid ranking, personalized passenger tracking, or a merchant endorsement.
- **Partner status:** shown as "Approved pilot participant" ONLY when the current review/approval lookup returns that slug; failure to query approval returns an empty list. Other results are marked "Independent public listing · Not a pilot partner".
- **Outbound action:** `/go/[businessSlug]` maintains first-party allowlisted HTTPS destination redirects; click is not evidence of a purchase or driver reward. The existing verified-placement event logic can record QA observations without monetization.
- **Driver recruitment `/driver-survey`:** copy now describes mood-led discovery, voluntary scan UX, removable signage, early unpaid evaluation, and separately approved QR distribution. Includes preview of the rider experience.
- **Tests:** regression checks for mood/county filtering, Surprise Me rotation, empty results, max-five picks, and QR redirect + revoked assignment denial. These new tests require local/CI verification.

The `/discover` page does not require a verified placement because discovery remains free. Attribution proofs are only established by `/p/[token]` after authoritative assignment validation.

## Driver onboarding and field safety gate

**First cohort target: five founding drivers**, individually onboarded in Miami-Dade/Broward. Complete before handing out a printed code:
1. Verify driver's voluntary consent and basic participation eligibility, and document an agreed scope, pilot duration and feedback contact. Do not ask for rideshare credentials, passenger information or private trip data.
2. Confirm removable placement is safe and permitted by relevant operator/platform rules and applicable law; do not obstruct visibility, seat belts, airbags, mirrors, or rider access. Do not imply Uber/Lyft endorsement or guarantees of earnings.
3. Issue a *unique*, opaque token only through the authorized admin lifecycle, link it to a specific approved placement and driver, and test issue/reassign/revoke. No hardcoded public driver identifiers in tokens or links.
4. Use an isolated and verified preview Supabase project or explicitly authorized disposable local end-to-end test system; no live production database, money ledgers or rewards. Current QR entry intentionally fails closed in production and cannot be released without a separate approved production acceptance gate.
5. Run supervised end-to-end phone checks: mobile scan, landing, county+mood selection, Surprise Me, approved destination outbound, accessible text/keyboard behavior, network failure resilience and revoked token -> 404.
6. Collect voluntary feedback on QR visibility, ease of browsing, which categories matter, what the rider found interesting, and whether they plan to visit. Do not collect passenger identity, ride location, exact trip destination, payment details or Uber/Lyft account information.

## Pilot success measures (nonfinancial)

- Drivers onboarded and approved, codes issued, placement audits performed, and revocations proven.
- QA scan events and independently verified destination clicks; separate QA from real passenger actions.
- Rider opt-in feedback on discovery relevance and journey usability, using aggregate, privacy-conscious reporting.
- Merchant listing accuracy and permission for any claimed promotion. Public catalog entries do not imply participation.
- No earnings or payable rewards; scans/clicks do not count as merchant conversions.

## Release blockers

Existing P0 table privileges remain: `anon` and `authenticated` can still effectively TRUNCATE financial and sensitive tables in historical replay. All least-privilege rehearsals were rolled back, and `supabase_admin` default table grants remain unrestricted. Financial operations remain disabled by default. Real operator Auth/JWT/HTTP authorization and approved production data isolation have not passed. GitHub Actions CI has not yet been confirmed green for this iteration.

**Current decision: driver interest/recruitment and isolated demonstrations may proceed; public QR distribution, live merchant finance and driver rewards remain NO-GO until gated approval.**
