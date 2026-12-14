import { describe, expect, it } from "vitest";
import { issueOutboundProof, verifyOutboundProof } from "./rlgProof";
const key = "pilot-proof-secret-32-characters-minimum";
describe("server-only outbound evidence integrity", () => {
  it("verifies server-issued proofs only", () => {
    const proof = issueOutboundProof("the-compere-touch", "driver1", "https://thecomperetouch.com", key);
    expect(verifyOutboundProof(proof, key)).toBe(true);
    expect(verifyOutboundProof({ ...proof, businessSlug: "forged" }, key)).toBe(false);
    expect(verifyOutboundProof({ ...proof, signature: "0".repeat(64) }, key)).toBe(false);
  });
  it("never issues an unsigned claim with a missing or weak key", () => {
    expect(() => issueOutboundProof("x", "", "https://example.com", "")).toThrow();
  });
});
