import { describe, expect, it } from "vitest";
import { issueOutboundProof } from "./rlgProof";
import { verifiedMerchantOutboundEvents, type PersistedOutboundEvent } from "./referralEvidence";
const secret = "qa-signed-proof-key-longer-than-32-chars";
const proof = issueOutboundProof("the-compere-touch", "driver-1", "https://thecomperetouch.com", secret);
const row: PersistedOutboundEvent = {
  id: "persisted-1", business_slug: proof.businessSlug, driver_slug: proof.driverSlug,
  category: "Care & Recovery", created_at: proof.timestamp,
  metadata: { source: "server_redirect", environment: "production", proof },
};
describe("merchant-facing proof excludes untrusted traffic", () => {
 it("includes one valid persisted and signed production outbound request", () =>
   expect(verifiedMerchantOutboundEvents([row], secret)).toHaveLength(1));
 it("deduplicates by server-issued nonce", () =>
   expect(verifiedMerchantOutboundEvents([row, { ...row, id: "retry-2" }], secret)).toHaveLength(1));
 it("rejects browser spoof, wrong business, and altered signed token", () => {
   expect(verifiedMerchantOutboundEvents([{...row, metadata: {...row.metadata, source:"browser"}}],secret)).toHaveLength(0);
   expect(verifiedMerchantOutboundEvents([{...row, business_slug:"forged"}],secret)).toHaveLength(0);
   expect(verifiedMerchantOutboundEvents([{...row, metadata:{...row.metadata, proof:{...proof, businessSlug:"forged"}}}],secret)).toHaveLength(0);
 });
 it("never counts preview, QA, or missing configuration", () => {
   expect(verifiedMerchantOutboundEvents([{...row, metadata:{...row.metadata, environment:"preview"}}],secret)).toHaveLength(0);
   expect(verifiedMerchantOutboundEvents([{...row, metadata:{...row.metadata, test:true}}],secret)).toHaveLength(0);
   expect(verifiedMerchantOutboundEvents([row],"")).toHaveLength(0);
 });
 it("rejects timestamps beyond five minutes from persistence", () => {
   const late = new Date(Date.parse(proof.timestamp) + 10*60_000).toISOString();
   expect(verifiedMerchantOutboundEvents([{...row, created_at:late}],secret)).toHaveLength(0);
 });
});
