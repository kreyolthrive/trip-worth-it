import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyLocalQaOperatorAssertion } from "./rlgLocalOperatorAssertion";

const secret = "s".repeat(64);
const actor = "33333333-3333-4333-8333-333333333333";
const now = 1800000000;
function make(payload: Record<string, unknown>, key = secret) {
  const content = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return content + "." + createHmac("sha256", key).update(content).digest("base64url");
}
const claims = {
  sub: actor, iss: "rlg-disposable-test-harness",
  aud: "rlg-local-review-qa", iat: now - 5, exp: now + 120,
};

describe("disposable operator test assertion verification", () => {
  it("accepts only a valid, fresh, correctly signed test actor", () => {
    expect(verifyLocalQaOperatorAssertion(make(claims), secret, now)).toBe(actor);
  });
  it("denies forgery, wrong issuer/audience, missing key and arbitrary subject", () => {
    expect(verifyLocalQaOperatorAssertion(make(claims, "wrong".repeat(20)), secret, now)).toBeNull();
    expect(verifyLocalQaOperatorAssertion(make({ ...claims, iss: "external" }), secret, now)).toBeNull();
    expect(verifyLocalQaOperatorAssertion(make({ ...claims, aud: "different" }), secret, now)).toBeNull();
    expect(verifyLocalQaOperatorAssertion(make({ ...claims, sub: "caller@invalid" }), secret, now)).toBeNull();
    expect(verifyLocalQaOperatorAssertion(make(claims), undefined, now)).toBeNull();
  });
  it("denies expired, far-future and excessively long-lived test assertions", () => {
    expect(verifyLocalQaOperatorAssertion(make({ ...claims, exp: now - 1 }), secret, now)).toBeNull();
    expect(verifyLocalQaOperatorAssertion(make({ ...claims, iat: now + 60 }), secret, now)).toBeNull();
    expect(verifyLocalQaOperatorAssertion(make({ ...claims, iat: now - 301 }), secret, now)).toBeNull();
    expect(verifyLocalQaOperatorAssertion(make({ ...claims, exp: now + 500 }), secret, now)).toBeNull();
  });
});
