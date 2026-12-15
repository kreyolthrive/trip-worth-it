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


## 2026-12-14 continuation — evidence and blockers

### GitHub Actions failures
- Original runs: 49325029550 and 49325095067 (failed).
- Jobs 151778416291 and 151778641703 report runner_id 0, blank runner_name and no steps; job-log fetch returned BlobNotFound.
- Subsequent branch push/PR runs also report failure without step output. No passing CI is established. Confirm GitHub Actions availability/billing, then rerun and inspect actual lint, TypeScript, build and test failures.
- Source-only audit found and fixed duplicated invalid SQL in the sale reconciliation migration. Added Vitest API and webhook tests and changed vitest.config.ts to include app/**/*.test.ts. None of these test suites has been demonstrated passing.

### Supabase connection / applied migration evidence
- Connected Supabase accounts expose only BizSproutAI Production (kspvdcjcqybswmygwort) and motivecrew-validation (qelxpxiffdfoubxoosiy).
- Dedicated Rider Local Guide project rodtivwdexjxkdgjgpbl is NOT available via the connected Supabase tool account. No Rider Local Guide schema migrations were applied to any remote database. Neither unrelated project was touched.
- An isolated Rider Local Guide sandbox is required for migration replay, persisted feedback submission tests, QR attribution checks, admin access tests, rewards, and Stripe checkout ledger assertions.
- Run `supabase db advisors` and validate the full migration chain in a disposable database before applying any migration elsewhere. Do not claim successful execution from checked-in SQL alone.

### Stripe sandbox evidence
- Available test-only Stripe account: Discover Miami While Your drive sandbox, acct_1UAJuzLi65Fvkvvc, livemode=false.
- List of test PaymentIntents contained one successful destination-charge PaymentIntent with application_fee_amount; it had no Rider Local Guide transaction metadata. This proves provider sandbox capability only, NOT an RLG checkout integration.
- Stripe sandbox GetPaymentLinks returned 0; GetCheckoutSessions returned 0. Two connected test accounts were visible. No passenger Stripe Payment Link exists in this account.
- App includes merchant-owned external web, booking and call links that must be reviewed individually. No passenger fee is authorized. Browsing and feedback stay free.

### New branch changes (not enabled / not validated end-to-end)
- Public mobile /feedback, `/api/feedback` and server-only persistence RPC with limited abuse prevention. Test-only database migration pending.
- /miami feedback invitation and attribution continuity through driver slug/campaign.
- Legacy internal dashboard authentication gate, protected administrative feedback view and ambassador review/actions.
- /ambassador and /api/ambassador/* use a Supabase Auth email-code flow with server-verified matching driver identity, published terms and enrollment review.
- Sale checkout reservations + existing transaction/reward ledger integration, approved-by-default-false economic gates, pure commission/refund helper, signed test webhook, refund/dispute ledger entries, paid-claim reconciliation, read-only sale-audit view.
- `RLG_ENABLE_TEST_CHECKOUT=true` **and** `RLG_ENVIRONMENT=test` **and** an explicitly matching `RLG_TEST_SUPABASE_REF` distinct from `RLG_PRODUCTION_SUPABASE_REF` **and** `STRIPE_TEST_SECRET_KEY=sk_test_...` are required. These must be configured only for a dedicated test deployment. No production checkout or payouts.
- Admin-only Connect onboarding endpoint generates test account links only for previously bound merchants; does not automatically provision or approve accounts.

### Important unresolved design / implementation gaps
1. Full database integration tests, successful Stripe test Checkout PaymentIntent, signed webhook replay/refund/dispute handling and provider balance reconciliation have not been performed.
2. Stripe application fees/transfer reversals on refund or dispute are **not proven**; ledger entries alone do not move or reclaim Stripe funds. Before financial activation, explicitly implement and test provider-side refund behavior and `reverse_transfer`/`refund_application_fee` handling with proper idempotency, where appropriate to the charge structure.
3. Verify the existing qualified-lead ledger/payout behavior remains independent and safe alongside new sale rewards; block any scheduler path that could mark sale rewards payable without approved claims.
4. Reward balancing and paid claims require a verified payout transfer and state reconciliation, not just table status updates. No real payouts have occurred.
5. Driver email-code flow requires correctly configured Supabase Auth email OTP template and an associated verified user. No customers were enrolled.
6. Current Basic-admin pilot control should be replaced by session/SSO + CSRF controls before handling real financial data. Driver admin isolation and rate limiting need adversarial tests.
7. The current early-phase webhook and SQL implementations require manual security review and end-to-end verification before they should be considered production-quality.

### Decisions held for approval
- Merchant commission percentage or fixed fee and an approved versioned agreement.
- Driver-specific reward configuration, eligibility and reward hold.
- Charge and settlement liability, Stripe processing and refund fee allocation.
- Verified transaction attribution window and applicable paid products/offers.
- Payout timing and disputes and off-platform transaction policy.

**NO GO.** All migrations unapplied; checkout disabled; no production settings changed, no live payments, no payouts, no merge and no deployment.


## Merchant recurring subscription revenue — additional planning assignment (Dec 14, 2026)

See [RLG_MERCHANT_SUBSCRIPTIONS_ROADMAP.md](./RLG_MERCHANT_SUBSCRIPTIONS_ROADMAP.md) for the code-reviewed subscription architecture, Free/Standard/Featured/Premium entitlement hypotheses, authenticated merchant portal specifications, Stripe Billing lifecycle/webhooks, separate cash ledgers, 20/50/100 paying-merchant cost and MRR scenarios, founding-merchant pilot, security test gates and unapproved owner decisions. Existing merchant `pricing_model='subscription'` is **not** a subscription implementation. The subscription plan requires separate merchant platform-billing ownership and invoices; do not combine with the Connect settlement/commission system. No paid tiers or Stripe Billing objects are activated, and no migrations were applied.
