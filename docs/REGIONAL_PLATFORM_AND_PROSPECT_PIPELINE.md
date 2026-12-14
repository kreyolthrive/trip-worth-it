# Rider Local Guide — regional launch contract

## Launch geography

**Active:** Miami-Dade County and Broward County, Florida. This is a regional discovery platform, not a storefront-only map. City, physical base county, service reach, service counties, and listing type are separate fields. A countywide provider appears in every county it actually serves. No Florida-wide entries are currently activated.

**Future:** Statewide reach and listing type are represented in the schema for later verified providers, but **statewide publication is intentionally disabled** for this launch.

## Core categories

The six initial categories remain: Food & Restaurants, Beauty / Barber, Auto / Mechanic, Tax / Legal, Care & Recovery, Events / Attractions. An optional Shopping & Local Finds directory section accommodates the already-supplied retail businesses; it is **not** a seventh core recruitment category. Empty core categories can offer business-pilot onboarding without fake listings.

## Public directory data contract

- Business slug, name, description and category.
- Physical city and county, if the business has a confirmed base.
- `serviceReach`: `local`, `countywide` or (future-only) `statewide`.
- `serviceCounties`: explicit list drawn from Miami-Dade/Broward for the pilot.
- `listingType`: `local_business`, `regional_provider` or (future-only) `statewide_provider`.
- Official source URL, website/contact URL, optional address/phone and authorized media assets.
- `pilotStatus`: participating vs unclaimed. A public listing NEVER implies paid partnership or endorsed offers.
- `directoryRole`: optional landmark designation for well-known rider destinations that should not automatically enter merchant prospecting.

The initial catalog remains code-backed. No database schema changes, backfills or production imports have been performed. Prior to live publication the source-based city, county, service coverage and operating details require review, particularly mobile service providers and meeting points.

## Private business prospect pipeline (not a public listing field)

Use a private, access-controlled workspace or dedicated RLS-protected table (to be implemented in a separate security-reviewed change) for:
`prospect_id`, `business_slug`, `business_name`, `county`, `category`, `premium_offer_evidence`, `review_count`, `review_source`, `review_checked_at`, `owner_contact_route`, `outreach_status`, `last_contact_at`, `next_action_at`, `partnership_opportunity`, `outcome`, and `consent/partner_approval`.

Allowed outreach statuses: `research`, `qualified`, `ready_to_contact`, `contacted`, `follow_up`, `pilot_invited`, `pilot_accepted`, `declined`, `do_not_contact`. None may be inferred from a public directory listing. Do not expose owner phone/email notes, negotiations, review thresholds or conversion reports publicly. Prioritize verified independent premium operators with modest review footprints; well-known destinations remain rider-useful.

## Measurable proof and rollout gates

Website CTAs can flow through `/go/<slug>` for first-party signed outbound-request logging, viewed only in the restricted `/internal/referral-proof` report when storage and signing secrets are configured. A link click is **not** proof of a sale. Separately validate booked/qualified enquiries. Configure `RLG_PROOF_SIGNING_KEY` securely server-side.

Release only after GitHub CI and Vercel preview pass, internal routes and RLS are independently reviewed, and a real signed redirect is verified against persisted data. Keep production unmodified until those gates pass.
