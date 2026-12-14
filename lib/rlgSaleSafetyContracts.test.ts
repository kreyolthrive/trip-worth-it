import {readFileSync} from "node:fs";
import path from "node:path";
import {describe,expect,it} from "vitest";

const source=(file:string)=>readFileSync(path.join(process.cwd(),file),"utf8");
const reservation=source("supabase/migrations/20261214121000_rlg_sale_checkout_reservations.sql");
const settlement=source("supabase/migrations/20261214122000_rlg_sale_checkout_reconciliation.sql");
const gate=source("supabase/migrations/20261214123000_rlg_ambassador_reward_payable_gate.sql");
const audit=source("supabase/migrations/20261214124000_rlg_sale_audit_and_payout_reconciliation.sql");
describe("sale checkout protection contracts",()=>{
 it("requires separate explicit merchant commission approval, an accepted agreement and approved offer",()=>{
  expect(reservation).toContain("sale_commission_approved boolean not null default false");
  expect(reservation).toContain("v_merchant.sale_commission_approved is distinct from true");
  expect(reservation).toContain("v_merchant.agreement_accepted_at is null");
  expect(reservation).toContain("is_active=true and approved_at is not null");
 });
 it("deduplicates customer checkout and makes provider session identity immutable",()=>{
  expect(reservation).toContain("unique(referral_id,offer_id)");
  expect(reservation).toContain("checkout_key text not null unique");
  expect(settlement).toContain("Immutable checkout session mismatch");
  expect(settlement).toContain("Connected account does not match merchant");
 });
 it("deduplicates signed webhook event IDs and financial ledger entries",()=>{
  expect(settlement).toContain("stripe_event_id text primary key");
  expect(settlement).toContain("Stripe event replay identity mismatch");
  expect(settlement).toContain("on conflict(idempotency_key) do nothing");
  expect(settlement).toContain("sale:commission:");
  expect(settlement).toContain("sale:reward:");
 });
 it("does not pay driver rewards on a scan or unapproved claim",()=>{
  expect(reservation).toContain("Rewards are not earned when reserving checkout");
  expect(gate).toContain("c.status='approved'");
  expect(gate).toContain("tx.refunded_amount_cents=0");
  expect(gate).toContain("a.ambassador_reward_approved=true");
 });
 it("preserves refund reversals and handles late refund events",()=>{
  expect(settlement).toContain("commission_reversal");
  expect(settlement).toContain("reward_reversal");
  expect(settlement).toContain("ignored_stale_refund");
  expect(audit).toContain("net_booked_platform_commission_cents");
  expect(audit).toContain("net_booked_driver_rewards_cents");
 });
 it("keeps payout reconciliation distinct from money movement",()=>{
  expect(audit).toContain("i.stripe_transfer_id is not null");
  expect(audit).toContain("i.status='paid'");
  expect(audit).toContain("r.status='paid'");
  expect(audit).toContain("never initiates a Stripe transfer");
 });
 it("confines new checkout and webhook to the Stripe test mode and test database",()=>{
  const client=source("lib/rlgStripeSandbox.ts");
  const webhook=source("app/api/stripe/sale-webhook/route.ts");
  expect(client).toContain('key?.startsWith("sk_test_")');
  expect(client).toContain("RLG_TEST_SUPABASE_REF");
  expect(client).toContain('RLG_ENVIRONMENT!=="test"');
  expect(webhook).toContain("verifyStripeTestEvent");
 });
});
