# Rider Local Guide — Merchant subscriptions and founding merchant pilot

**Status:** Architecture proposal and pricing hypotheses only. Added to draft PR #7 on 2026-12-14. No subscription migration, billing code, Stripe product/price, payment, credential change, deployment, or authorization was executed.

**Launch scope:** Miami-Dade and Broward County, Florida.

## A. Existing-code audit (branch `feat/rlg-ambassador-feedback-payments-audit-20261214`)

| Capability | Verified code location | Assessment |
| --- | --- | --- |
| Public business listings, images, curated presentation | `app/miami/page.tsx`, `components/BusinessMediaGallery.tsx` | Exists as hardcoded/curated UI. NOT entitlement-controlled. |
| Business intake | `app/business-pilot/page.tsx`, `components/BusinessPilotForm.tsx`, `app/api/business-intake/route.ts` | Form and API exist; no merchant account claim/auth or billing conversion. Actual remote persistence unverified. |
| Business engagement metrics | `app/api/business-actions/route.ts`, `app/internal/business-actions/page.tsx`; `rlg_record_business_action_with_referral` | Tracking and private aggregate view exist; cannot assume reliable analytics until dedicated preview DB verified. |
| Merchant account | `rlg_merchant_accounts` in `20260820180222_rlg_monetization_foundation.sql` | Connect account and agreement records exist; `pricing_model='subscription'` is only an enum value. Does not implement recurring plans or Stripe Billing. |
| Merchant portal / authentication | `app/internal/business-actions/page.tsx` is admin-only; `app/dashboard` is not an owned merchant billing portal | Missing; do not expose one business's metrics/billing to another. |
| Stripe Connect sale charge and reward ledger | Earlier PR #7 branch `app/api/sale-checkout`, `app/api/stripe/sale-webhook`, `rlg_transactions`, commission and driver ledgers | Separate, test-only and unverified; NOT the basis for subscription billing. |
| Stripe Billing recurring subscriptions, products, plans, invoices, portal, subscription webhook | No corresponding dedicated route or subscription ledger in inspected source | Missing. |
| Business-sponsored placements, campaign contracts and verified delivery | Existing UI has 'featured' cards and referral campaign fields | Visual concepts/tracking partly present; not independently purchasable or entitlement-enforced. |
| Subscription receipts, failed renewals, proration, cancellation, refunds | No recurring billing records or handlers in inspected source | Missing. |

**Design conflict to resolve:** Legacy `rlg_merchant_accounts.pricing_model` mixes commercial models in a single enum. Keep it as a legacy/transaction-commission concept; do not set it to `subscription` and thereby accidentally disable eligible purchase/lead flow. Add an independent merchant service-billing aggregate instead.

**Source and testing limits:** This is a source review, not an applied schema or live billing audit. The Rider Local Guide preview Supabase connection, signing key and migration verification remain absent. Do not reuse BizSproutAI or MotiveCrewAI resources.

## B. Architecture: platform subscription revenue separate from transaction commissions

One legal business may have:
1. **Merchant identity**: `rlg_businesses.id` plus verified owner/admin memberships, geographic scope, and associated public listing.
2. **Platform subscription billing account**: Stripe Billing **Customer** on the Rider Local Guide platform account; recurring Stripe **Subscription** and monthly Stripe **Invoice** for listing/analytics/placement services. Payments benefit the platform only. Do not set `transfer_data`, `application_fee_amount`, or Connect account context on subscription charges.
3. **Marketplace settlement account**: existing `rlg_merchant_accounts.stripe_account_id` for Connect destination charges and approved fee agreements under separately verified customer sale transactions.
4. **Promotion/campaign agreement**: campaign ID, eligible impressions/actions, duration, inventory budget, placement/creative moderation and separately approved billing source. Avoid pretending a promotion payment is an eligible customer transaction.

Prefer Stripe Billing hosted subscription Checkout and hosted Billing Customer Portal with authenticated server-created sessions. It handles recurring invoices, payment method updates, renewals and changes. Supabase stores authoritative merchant ownership and a reconciled, audited projection of Stripe billing events. Stripe remains authoritative on cash settlement; do not trust success/cancel redirects to grant entitlements.

### Proposed future schema (NOT created)

- `rlg_merchant_memberships`: id, business_id FK, auth_user_id FK, role ('owner','billing_admin','editor','viewer'), verified_at, revoked_at, unique owner-per-business rules, membership audit. Server verifies the authenticated user and business ownership. Never authorize via client-supplied business_id alone.
- `rlg_subscription_plan_catalog`: internal plan key, version, display label, proposed USD price in integer cents, billing interval, Stripe Price ID test/live per environment, `approved_at`, active_from/to, serialized entitlement policy, catalog hash, owner approval record. Approval null = **no paid checkout**.
- `rlg_merchant_billing_customers`: business_id unique, platform Stripe Customer ID unique, email verification status, tax location, consent records, environment.
- `rlg_merchant_subscriptions`: business_id unique for active subscription, Stripe Subscription ID unique, plan catalog/version FK, provider status, current period start/end, trial end, cancel_at_period_end, cancellation requested/effective date, past-due/grace policy, latest invoice ID, last event timestamp, version, environment. History table for multiple terms and reactivation. A customer may have old canceled subscriptions.
- `rlg_merchant_subscription_invoices`: Stripe Invoice ID unique, subscription ID, event/source IDs, gross due, paid, refunded, amount remaining, currency, invoice period, hosted invoice URL, payment intent/charge ID, status, provider timestamps, created/updated. Never expose payment method secrets.
- `rlg_subscription_financial_entries`: idempotency key unique, invoice/payment/refund reference, entry_kind (subscription_charge, subscription_payment, subscription_refund, billing_adjustment, tax etc.), signed amount cents, currency, date; append-only, service-role only. **Never** insert these rows into `rlg_commission_ledger` or `rlg_driver_reward_ledger`.
- `rlg_subscription_webhook_events`: Stripe event ID unique, object ID, payload hash, livemode, processing status, received/processed times, error and retry count. Do not retain full PII-heavy Stripe payload unnecessarily.
- `rlg_merchant_entitlement_grants`: business ID, catalog version, source subscription, entitlement code/value, start/end, reason, last_verified_invoice, revocation status; derived and recomputable.
- `rlg_merchant_placement_inventory`: listing area/category/county, capacity, active placement, start/end, administrative approval; enforce booked inventory rather than unlimited implicit featured slots.
- `rlg_merchant_plan_change_requests` and `rlg_subscription_audit_events`: actor membership or admin ID, requested/approved plan, timing and proration option, old/new values, rationale, event ID; immutable history.
- `rlg_merchant_metric_daily`: business ID, source type, UTC/local reporting date, count of *deduplicated* identifiable impressions/actions/leads, test/bot exclusion flags, attribution confidence and aggregation source. No visitor/driver private details.

All tables RLS-enabled; financial writes service-only and verified signed-webhook/application backend only; owner-scoped read views or RPCs with explicit `auth.uid()` membership predicate; restrict service-role access from client. Immutable invoice/refund economics and event IDs. All records include environment and versioned plan/terms; prevent accidental sandbox/production cross-contamination.

### Financial separation invariant

Subscription cashflow:
`Platform Stripe Billing Customer -> recurring Subscription -> Invoice -> payment/refund -> subscription_ledger -> merchant entitlements`

Customer sale cashflow:
`Passenger approved business purchase -> Stripe Connect charge -> business proceeds + application fee -> rlg_transactions -> rlg_commission_ledger -> conditional rlg_driver_reward_ledger`

No cross-ledger foreign keys used to infer commission, no shared idempotency namespace, no automatic driver rewards from subscription renewals, and no implicit discount of commission because a merchant subscribes. Any future bundle discount must be an explicit independently approved policy with separate financial entries and traceability. Subscription MRR reports exclude GMV, driver rewards, and platform transaction fees.

## C. Pricing hypotheses and entitlement policy

These monthly USD prices are **not approved**: Free $0, Standard $49, Featured $149, Premium Partner $299. Keep amounts in a versioned catalog, NOT frontend conditionals or magic Stripe price IDs.

| Feature | Free public | Standard | Featured | Premium partner |
| --- | --- | --- | --- | --- |
| Basic curated listing and geographic category eligibility | Yes, moderation required | Yes | Yes | Yes |
| Listing copy edits | Request edits | Verified merchant self-service | Self-service | Self-service, priority review |
| Photos | 1 proposed | Up to 4 proposed | Up to 8 proposed | Up to 12 proposed |
| Category visibility | One relevant category | Up to 2 relevant categories | Up to 3 relevant categories | Up to 4 relevant categories |
| Featured placement | No | No | Eligible for limited inventory subject to scheduling | Higher-priority eligibility subject to capped inventory |
| Campaign tools | No | Campaign inquiry only | Submit one proposed campaign at a time for approval | Up to 2 concurrently proposed approved campaigns, subject to availability |
| Analytics | Public-level aggregate only | Monthly views/clicks summary | Weekly summary, CTA breakdown | Weekly summary plus campaign attribution and monthly review |
| Promotional opportunities | None promised | Request consideration | Eligible for a curated placement window | Eligible for priority campaign review and curated partnership discussion |
| Photos/creative assistance | None | Guidance | Template toolkit | One proposed content review per month |
| Merchant support | General intake | Standard response queue | Priority queue | Priority review/quarterly check-in |
| Business checkout/transaction commissions | Separately approved only for **all** tiers | Same | Same | Same |

**All values above beyond baseline are product-design hypotheses**, including photo counts, placement allocation, campaign slots and frequency. Owner must approve capacity, service labor and support commitments; otherwise remove them before marketing. No purchased plan guarantees traffic, impressions, conversions, revenue, exclusivity, specific driver distribution, or a particular rank. Paid placement requires conspicuous 'Sponsored' or 'Featured' labeling and relevance/quality floors. Keep a non-paid discovery path in all counties/categories.

Recommended launch simplification: release Free + Standard first after evidence, offer Featured/Premium as **manually approved founding-partner packages** until placement capacity and support cost are demonstrated. Do not advertise guaranteed number of impressions.

## D. Subscription lifecycle and webhook contract

States: `catalog_proposed` (never billable), `merchant_verified`, `checkout_pending`, `incomplete`, `trialing`, `active`, `past_due`, `grace` (local computed from approved policy), `unpaid`, `paused`, `cancel_at_period_end`, `canceled`, `incomplete_expired`. Mirror Stripe subscription statuses rather than writing provider states from client redirects.

- **Enrollment**: authenticated owner/billing_admin -> verify business membership -> capture approved terms/version & authorization -> server retrieves approved plan Price ID and creates platform Billing Checkout Session using stable idempotency key. Free enrollment is an entitlement decision, no card or Stripe subscription.
- **First payment/renewals**: verify raw signature/timestamp and account/livemode -> write deduplicated event -> fetch canonical Stripe invoice/subscription -> reconcile invoice rows + amount paid -> grant or extend entitlements only when invoice is paid (or approved trial). No entitlement on `checkout.session.completed` alone.
- **Dunning**: on `invoice.payment_failed` or `invoice.payment_action_required`, show customer action; owner-approved grace window (example under evaluation: 7 days, **not approved**); once expired, remove paid featured inventory and revert to free listing without deleting listing or historical analytics. Never repeatedly charge from our application.
- **Upgrades/downgrades**: request -> preview prorations and timing with Stripe, explicit user acknowledgment -> owner-scoped server mutation with idempotency and an immutable plan-change audit -> only grant new entitlements once the corresponding charge is confirmed; downgrade at period end by default. Policy is owner-approval dependent.
- **Cancel**: offer self-service cancellation with terms clearly displayed. Prefer cancellation at period end by default if legally and contractually appropriate; preserve free listing. On `customer.subscription.deleted` or final period expiration revoke only subscription-paid entitlements.
- **Refund/credit**: use Stripe Billing refunds/credit notes and reconcile `charge.refunded` / `refund.updated` plus invoice/credit note objects; append compensating records, never delete originals. A refund does not alter `rlg_commission_ledger`.
- **Webhook classes to handle**: `customer.subscription.created/updated/deleted`, `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`, `invoice.finalized`, relevant `checkout.session.completed`, refunds/credit notes, and entitlement update events when using Stripe's entitlement product. Obtain canonical object state rather than assuming event order.
- **Secure endpoints (future)**: `POST /api/merchant/billing/checkout`, `POST /api/merchant/billing/portal`, `POST /api/stripe/subscription-webhook`, `GET /api/merchant/subscription`, `GET /api/merchant/invoices`, `GET /api/merchant/performance`. Server-only Stripe SDK/api key, separate subscription webhook signing secret from sale webhook, and exact owner-role checks. Browser cannot submit a price, amount, Stripe customer ID or merchant identity as authoritative.
- **Reconciliation**: scheduled nightly server read-only Stripe reconciliation of subscription, invoice, refund and credit state to local projection, with alert on orphan customer, duplicate active subscription, paid-but-unentitled, entitled-but-unpaid, wrong livemode, wrong business ownership and invoice-amount mismatches. No automated destructive corrections without policy approval.
- Test duplicate and out-of-order webhooks, timed-out checkout session, failed payment, trial expiry, restart/replay, concurrent upgrades, proration, cancel/resume, partial refund/credit, missing signature, wrong Stripe customer, unauthorized merchant, and tenant isolation.

## E. Merchant dashboard: reuse vs new

Merchant portal requires verified owner membership and organization/role switching; existing `app/dashboard` is not merchant billing. Proposed `/merchant` has sections **Overview**, **Listing**, **Performance**, **Plan & Benefits**, **Billing & Invoices**, **Campaign Requests** and **Account/Team**.

- Overview: currently active plan, exact entitlement status, next invoice date/amount, category, listing preview, operating county and recent interactions; no guessed pending revenue.
- Listing: edit description/photos/category within approved limits, preview mobile, moderation queue, brand safeguards. Existing hardcoded `app/miami/page.tsx` needs data-driven render and placement inventory before activating paid tiers.
- Performance: show verified unique guide views where instrumentation exists, clicks/calls/directions/request-info and time windows; data freshness and known limits; distinguish referral, lead and verified customer sale. Avoid exposing driver names, passenger details and raw cookies. Reuse `business_actions` aggregates only after bot/dedupe verification.
- Plans: read-only public catalog with approved benefits, show current tier and pending changes; explicit upgrade/downgrade quote and cancellation via server-validated Stripe Billing Customer Portal.
- Billing: invoice date, status, amount, Stripe-hosted PDF/receipt link if authenticated owner; no raw card details; payment retry and failure alerts.
- Campaigns: submit proposed promotion and creative, review moderation/approval, inventory and reporting. Do not imply that a premium purchase automatically entitles a merchant to controlled driver distribution.
- Admin: manage claims, ownership verification, catalog approvals, feature grants, inventory, refund/credit audits and subscription exceptions. No admin override without audit and two-person review for monetary adjustments.

## F. Unit economics — scenario MODEL, NOT forecast

**Inputs (hypothetical):** all paying merchants on proposed monthly prices, one successful domestic card payment per merchant per month, no tax or discounts; Stripe Payments domestic-card standard fee `2.9% + $0.30` plus Stripe Billing pay-as-you-go `0.7%` of subscription volume; modeled total `3.6% of MRR + $0.30 per paying merchant`. Fixed operating spend `$600/month` and variable service/support `$8 per paying merchant/month` are invented **cost assumptions for modeling only**, not actual budget. Operating costs exclude founder compensation beyond this placeholder, acquisition expenses, hosting overages, sales taxes, chargebacks, one-off onboarding, sponsored-ad delivery and transaction commission operations. Verify pricing against actual signed Stripe terms.

| Scenario | Standard | Featured | Premium | Gross MRR | Payment/Billing fees | Assumed operating costs | Monthly contribution | Contribution margin |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 20 paying, Standard-heavy | 14 | 4 | 2 | $1,880 | $73.68 | $760 | $1,046.32 | 55.7% |
| 50 paying, balanced | 25 | 15 | 10 | $6,450 | $247.20 | $1,000 | $5,202.80 | 80.7% |
| 100 paying, Premium-heavy | 30 | 40 | 30 | $16,400 | $620.40 | $1,400 | $14,379.60 | 87.7% |
| 20 paying, balanced sensitivity | 10 | 6 | 4 | $2,580 | $98.88 | $760 | $1,721.12 | 66.7% |
| 100 paying, balanced sensitivity | 50 | 30 | 20 | $12,900 | $494.40 | $1,400 | $11,005.60 | 85.3% |

**Formula:** Gross MRR = `49*S + 149*F + 299*P`. Processing + Billing = `0.036 * MRR + 0.30 * (S+F+P)`. Monthly contribution = `MRR - fees - [600 + 8*(S+F+P)]`. Contribution is NOT net profit; cost assumptions are intentionally simple and likely optimistic for hands-on Premium packages.

**Churn sensitivity, no replacement and same tier mix:** On 20 Standard-heavy MRR of $1,880, 5% merchant churn loses ~$94 MRR and 10% loses ~$188. On 50 balanced MRR $6,450, 5% loses ~$322.50 and 10% ~$645. On 100 Premium-heavy MRR $16,400, 5% loses ~$820 and 10% ~$1,640. These are expected-value estimates, not integer customer outcomes; ignore acquisition/reinstatement until separate assumptions are supplied.

**Break-even illustrative:** With fixed monthly cost $600, 100% Standard subscribers each contribute `49*(1-.036)-.30-8 = $38.936`, requiring **16** active paying merchants (rounded up). At balanced average price `$129` per paying merchant, contribution per merchant before fixed costs = `129*.964 - .30 - 8 = $116.056`, requiring **6**. These break-even counts increase sharply with realistic customer acquisition, owner time, premium support and paid placement costs. No revenue from commissions or add-on promotions is assumed, preventing double counting.

**Check rates and assumptions:** https://stripe.com/payments/pricing and https://stripe.com/billing/pricing (accessed Dec 14, 2026). Taxes, Stripe Tax, additional methods, international rates and any contracted Stripe fee may differ.

## G. Founding-merchant pilot proposal (unapproved)

- **Cohort:** first approach 15–25 independent operators across both counties; target a narrower 10–15 participating businesses to measure retention and value. Recruit across food, beauty, auto, tax/legal and care using verified existing local listings, manual introductions, and an opt-in business-pilot form. Avoid national chains and promised exposure volume.
- **Eligibility:** verifiable business/contact, relevant county/service area, adequate customer-facing information, signed no-guarantee participation/consent and verified ownership; no driver or passenger private details shared.
- **Trial:** proposed 30 days of free Standard-level functionality, then a pricing interview and **explicit opt-in** for any later paid subscription. No automatic charge, no card required for the unpaid pilot; optional manual consideration of Featured placements only where real inventory exists and creative is approved.
- **What merchants get:** live verified listing and approved photos, QR discoverability where independently eligible, basic engagement dashboard with trustworthy counts, one update request and one monthly insight summary. Optionally a moderated campaign inquiry, not guaranteed distribution.
- **Evidence:** impressions where measurable, unique guide/CTA interactions, qualified request-info leads, booking/payment proof only when verified, business feedback on value, cost to serve per merchant, retention/use, prospect-to-pilot conversion, willingness to pay at unprompted $49/$149/$299 price points, and signed intent to upgrade (NOT a payment). Compare responses by business type/county.
- **Decision gates:** collect at least two weekly observation snapshots plus end-of-trial interviews; judge based on **actual attributable valuable outcomes**, credible willingness to pay, support labor and available featured inventory. Suggested experiment criterion (not owner-approved): 30% or more of trial merchants explicitly elect to begin paid service at a quoted price, no unsolicited charges, while gross contribution after realistic service labor stays positive. Record confidence and sample-size limits. If insufficient, change tier packaging or value proposition rather than asserting success.
- **Ethics:** merchants retain Free Public Listing where eligible after trial, can withdraw, and receive clear cancellation/data handling terms. Do not portray a referral click as a sale or offer financial rewards for meaningless scans.

## H. Dependency and ordered roadmap — NO production authorization

1. **Current:** planning, code review and documentation only. Keep PR #7 draft; do not insert proposed price IDs into Stripe or add migrations.
2. Restore GitHub Actions and demonstrate reliable test execution for existing PR #7; no subscription code while launch-gate fundamentals remain failed.
3. Authorize the dedicated Rider Local Guide Supabase organization + an isolated preview project, credentials and signing key. Verify project ownership and refs; explicitly exclude BizSproutAI Production and MotiveCrewAI validation.
4. After authorization, implement and replay migration in **isolated preview only**, check schema/type correctness, cross-tenant RLS, indexes and immutable ledgers. Do not assume checked-in migration applies correctly.
5. Add approved plan/entitlement catalog, merchant authentication/ownership, free listing portal and read-only metrics; reconcile render/placement inventory.
6. Following separate approval, set up Stripe Billing test-mode platform Customer/Product/Price and test-only subscription checkout/portal; do not reuse connected-account settlement context. Test invoice failures, dunning, cancellation, proration, refunds, webhook idempotency and nightly reconciliation.
7. Pilot with explicit participation terms and **no auto-billing**, measure willingness to pay, then request owner authorization of final prices, entitlements and activation separately.
8. Security/acceptance: no cross-merchant data exposure, no payment methods or service-role keys in client, signatures and livemode checked, all POST changes CSRF-resistant, no duplicate subscription/cash entry or rewards, no paid entitlement without verified invoice/trial, no paid listing rank claims without inventory, and periodic Stripe-to-local reconciliation.

## I. Owner approval checklist (ALL unset)

- Approve or revise the 4 monthly prices and initial launch tiers.
- Approve photos, featured capacity/placement rules, analytics levels, campaign slots and support commitments.
- Approve trial duration and whether any billing details collected (recommend none for first unpaid pilot), conversion deadline and no-auto-charge terms.
- Approve upgrades/proration, grace period, cancellation/renewal and refunds/credits.
- Approve who legally owns merchant subscriptions, tax responsibilities, customer service, Stripe billing configuration and payment processor costs.
- Approve merchant onboarding verification and admin review permissions; agree on data-sharing/privacy and sponsorship disclosures.
- Separately approve commercial activation, preview migrations, Stripe test settings and eventual deployment only after evidence gates pass.

**NO-GO / UNIMPLEMENTED:** This document creates no runtime code, DB migration, Stripe Billing object, payment or payout. The prior PR #7 financial gates remain closed.
