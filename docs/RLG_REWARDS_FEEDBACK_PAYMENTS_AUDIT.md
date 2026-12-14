# Rider Local Guide — implementation audit and payment boundary (2026-12-14)

## Baseline
Repo: kreyolthrive/trip-worth-it; Next.js App Router + Supabase/PostgREST. Inspect live database and Stripe **separately**: checked-in SQL does not prove a migration has run or a payment has succeeded.

- Existing driver identity: public.drivers, driver_slug, active status; QR route app/d/[driverSlug]/route.ts. It records a pilot scan and propagates driver to /miami, but the redirect does not establish uniqueness or payment.
- Existing referral system: app/api/local-discovery/leads/route.ts, rlg_submit_qualified_lead, rlg_referrals, monetization-event outbox and reconciliation migrations. Lead events are distinct from settled sales.
- Existing financial foundation: rlg_merchant_accounts, rlg_driver_accounts, rlg_transactions, rlg_commission_ledger, rlg_driver_reward_ledger, rlg_payout_batches, rlg_payout_items.
- Existing Stripe *database* integration: 20260823153000_rlg_stripe_settlement_control.sql prepares consented merchant-paid qualified-lead fees, records PaymentIntent submissions and reconciles webhook event data. Its header explicitly says **it does not call Stripe or move money**. No app/api/stripe checkout or webhook HTTP handler exists in inspected tree. Merchant Stripe billing identity differs from Connect payout identity.
- Existing internal pages /internal/local-discovery and /internal/business-actions are tracking dashboards, not private self-service financial portals. Before exposing any sensitive records, protect legacy internal paths as well.
- Existing driver survey /driver-survey is external Google Forms. Passenger product feedback did not exist.
- Current passenger/business booking links in /miami must be reviewed individually for placeholders, vendor payment pages and contractual support. None constitutes platform-controlled Connect checkout without a Stripe flow and payment attribution.

## Added in branch
- /feedback mobile-friendly free anonymous feedback; /api/feedback persists to new RLS-protected Supabase table using service-role-only RPC, fingerprinted throttling and a honeypot.
- /miami feedback invitation and footer link; attribution is optional through public driver slug and campaign code, never financial proof.
- /internal/feedback and /internal/ambassadors read-only Basic-authenticated admin views. Pilot access uses RLG_ADMIN_PASSWORD (24+ characters). Prefer SSO/auth provider before production.
- rlg_ambassador_enrollments, rlg_ambassador_campaign_rules and rlg_ambassador_reward_claims extend existing driver and reward structures. Approved false by default. No rewards issued by these new tables and no payouts initiated.
- Pure approved-agreement Connect commission calculation utility and static contract tests.

## Proposed sale checkout (not enabled)
1. Merchant formally agrees to commission basis points, refund terms, attribution window and settlement liability. Admin records immutable agreement/version and merchant's Stripe Connect account status in rlg_merchant_accounts. Historical default basis points are **not authorization**.
2. Server verifies the merchant and buyer's eligible product/price, originating referral and expiration. Customer never supplies transaction totals, fee rates or connected account identity as authoritative values.
3. Backend creates rlg_transactions intent with canonical business/driver/referral snapshot and unique key; Stripe test-mode Checkout Session uses `payment_intent_data.application_fee_amount` and `transfer_data.destination` for a destination charge. The fee and merchant net are derived from the approved agreement. Stripe idempotency key is stable per intended checkout.
4. Signed Stripe webhook validates raw body, timestamp, signature and livemode, then deduplicates event IDs and reconciles by PaymentIntent/Checkout Session and corresponding transaction. Only verified payment success books commission earned; rewards remain pending through eligibility hold and disputes/refunds.
5. Refunds and disputes append compensating ledger entries, reverse unsettled driver rewards and maintain debts if already paid. Reconcile charge, balance transaction, application fee, transfer, refund, dispute, and payout identifiers nightly. Do not issue duplicate transfers.
6. Destination charges need review of Stripe's platform liability and dispute responsibilities. Separate charges and transfers should only be selected if business settlement requires deferred or multiple transfers; it adds custody/transfer complexity.
7. If merchants take payment outside checkout, platform cannot automatically deduct a commission. Enforce through documented agreements, transaction reporting, invoice/authorized billing, or integrated POS/booking payments. Unverified self-reported sales do not automatically produce driver rewards.

## External prerequisites
- Confirm **test-mode** Stripe platform and Connect availability, connected merchant onboarding, account capabilities and business agreement version.
- Confirm Supabase migrations applied, PostgREST RPC exposure, existing production grants, server-only credentials, DNS and hosting URL.
- Configure FEEDBACK_ABUSE_SALT, RLG_ADMIN_PASSWORD and existing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY. Keep secrets out of version control.
- Execute a test-mode payment/replay/refund/dispute matrix, verify durable ledger rows, and inspect provider balances before enabling any customer checkout.
- Obtain approval for each merchant fee, driver campaign reward, hold, payout timing, attribution window and eligible transaction type.
- Complete authenticated self-service driver dashboard and restricted admin editing/approval before any ambassador rewards go live. Protect all legacy /internal routes; this branch protects only the two new review routes.

## Release boundary
No production migration, Stripe configuration, real payment, payout, merge, or deployment is authorized or performed. All new financial paths are inactive by default.
