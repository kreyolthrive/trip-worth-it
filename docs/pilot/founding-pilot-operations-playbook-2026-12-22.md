# Rider Local Guide — Founding Pilot Operations Playbook

**Version:** draft, December 22, 2026. **Coverage:** Miami-Dade and Broward County only. **Target:** five founding drivers and ten independent founding businesses. **Current deployment status:** production NO-GO; recruitment is separate from real passenger QR deployment.

## 1. Daily operator rhythm

Morning: review inbound driver interest and the private business application queue. Record the source and date received; identify duplicates using access-controlled contact details outside the read-only QA dashboard. Do not treat a form submission as an approved listing or a driver survey as confirmed enrollment.

Midday: independently check the business's official website, location/service area, phone/contact, category, and owner permission to feature it. Review at least two distinct source signals where possible. Resolve discrepancies and record the source URLs and reviewer disposition. Keep private applicant contact information out of shared merchant reports.

Afternoon: check the current cohort status, open issues and next actions. Request consent for driver display testing only after safety and release approvals. Review QR events as **QA diagnostics**, never as earnings, customer purchases, or merchant conversions.

## 2. Business application review decision

Stages: `new` → `reviewed` (linked to vetted listing) → separate verification evidence `approved`, `rejected`, or `needs_review` → publication only when the latest evidence says `approved` and the listing remains active.

Record reviewer, date, application identifier, vetted business identifier, verification URLs, approval/decline rationale, owner permission, and whether any offer or commercial terms were explicitly agreed. An application cannot approve itself. Never infer endorsement or actual customer acquisition from a scan.

Any business that cannot be independently verified stays unapproved. A revoked/rejected latest review must immediately remove the pilot-partner claim; independent public-directory listings may remain if permitted by their separate publication rules.

## 3. Driver operating decision

For each of the five candidates: interest → independent eligibility/identity confirmation → signed participation terms → approved removable in-car display location → attributed QR assignment → QA device test → actual deployment approval. Record vehicle reference without license plate/VIN in shared reports. Driver payments or percentage-of-sales claims are not authorized.

Do not put the existing QA-only links from `/internal/placements` in a passenger vehicle.

## 4. Two-week measurement plan (proposed, not a claim of live activity)

Measure: eligible participating drivers, approved participating businesses, QR entry requests, approved-listing exposures, signed outbound requests, invalid/revoked attempts, merchant-confirmed leads/visits, pilot feedback, and incident count. Separate raw events, deduplicated events and outcomes independently confirmed by businesses. Capture a denominator (active displays, days in service and sample size) before comparing drivers.

Do not claim QR requests are unique passengers, verified purchases or income. Provide merchants only aggregate metrics scoped to their own consented listings and dates.

## 5. Daily tracker schema for operations

Driver record: opaque candidate ID, county, interest date, consent status, verification status, display-readiness status, QR assignment status, start date, next follow-up, incident/blocker.

Business record: opaque applicant ID, name, category, county, submission date, contact verified yes/no, owner permission yes/no, evidence reviewed date, reviewer, decision, vetted listing ID, approval status, next follow-up.

No real personal contact details should appear in public analytics, synthetic test fixtures, Git history, or screenshots.

## 6. Go / no-go gates

- **Recruitment:** the founding driver and business recruitment statements can be circulated with no income, customer, Uber/Lyft endorsement or immediate-partnership guarantees.
- **Private intake / review:** require authenticated operator access, least-privilege database rights, audit history, deduplication, throttle and consent controls.
- **Passenger QR pilot:** must pass real-device accessibility/usability, independent security review, full migration replay, QR assignment safety, safe removable display placement, consent and incident response plan.
- **Commercial activation:** no Stripe transactions, commissions, driver rewards, payout or merchant subscription billing until separate approvals and audited outcome eligibility.

## 7. Operational UI scope (draft)

`/internal/pilot-operations` is read-only. It queries only a strictly isolated preview or disposable loopback PostgREST instance. It shows latest 50 application records without contact details, active QA driver records, and reviewed-and-published linkage only when a reviewed intake's business ID is present in the approved publication view. These are QA-record counts, not confirmed live participants. The page cannot approve/reject/publish or mutate a database.

The local fixture has `reviewed_business_id`, but a hosted preview may not: until independently migrated and authorized, the UI fails safely with a generic unavailable message. Do not add hosted columns just to make the dashboard display.

## December 22 owner-verified build and next HTTP operations gate

Owner Mac ran `npm run build` at `688c6c7` and confirmed **108/108 tests across 27 files**, zero ESLint errors (two existing image optimization warnings), TypeScript and Next.js build success, and the new dynamic `/internal/pilot-operations` route in the route manifest. The read-only workspace is build accepted.

The disposable local `tests/http/run-local-postgrest-e2e.sh` now creates a random temporary operator password and passes it only to its loopback Next.js process and HTTP test client. The integration test checks anonymous access **401**, invalid credentials **401**, and an authorized operations page **200**. After a synthetic business application, the queue should show its pending status without email or other contact fields. After separate review and approval evidence, the restricted queue should show its linked approval. No production auth, hosted data, or real merchant information is used.

**The new HTTP integration steps have NOT YET been executed or verified on the owner Mac.** New contract-test expectation: **109 tests in 27 files**. Run `npm run build`, then `bash tests/http/run-local-postgrest-e2e.sh` from the clean isolated checkout with Docker running. A successful result is still only local QA, not a hosted security approval. PR #11 remains draft; production stays NO-GO.
