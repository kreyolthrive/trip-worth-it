import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createHmac } from "node:crypto";

const id = "11111111-1111-4111-8111-111111111111";
const business = "44444444-4444-4444-8444-444444444444";
const actor = "33333333-3333-4333-8333-333333333333";
const signingKey = "t".repeat(64);
function assertion(subject = actor, expires = Math.floor(Date.now()/1000)+120) {
  const claim = Buffer.from(JSON.stringify({sub:subject,iss:"rlg-disposable-test-harness",aud:"rlg-local-review-qa",iat:Math.floor(Date.now()/1000),exp:expires})).toString("base64url");
  return claim+"."+createHmac("sha256",signingKey).update(claim).digest("base64url");
}
const body = { action: "review", applicationId: id, businessId: business, reason: "Verified synthetic business details" };

function request(value: unknown, origin?: string) {
  const req = new NextRequest("http://127.0.0.1:3000/internal/api/business-reviews", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(value),
  });
  // Match the effective URL NextRequest exposes to the route. Never accept
  // arbitrary caller origins: explicit mismatches remain covered separately.
  req.headers.set("host", "127.0.0.1:3000");
  req.headers.set("origin", origin ?? "http://127.0.0.1:3000");
  req.headers.set("sec-fetch-site", origin ? "cross-site" : "same-origin");
  req.headers.set("x-rlg-qa-operator-assertion", assertion());
  return req;
}

describe("disposable local merchant review endpoint", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("RLG_ENVIRONMENT", "preview");
    vi.stubEnv("RLG_INTERNAL_USERNAME", "qa-operator");
    vi.stubEnv("RLG_LOCAL_OPERATOR_ASSERTION_KEY", signingKey);
    vi.stubEnv("RLG_LOCAL_POSTGREST_QA", "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA");
    vi.stubEnv("RLG_LOCAL_POSTGREST_KEY", "x".repeat(48));
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "x".repeat(48));
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:55442");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubEnv("VERCEL", "");
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => [{ operator_id: actor, role: "reviewer", active: true }] })
      .mockResolvedValue({ ok: true, json: async () => [{ id }] }));
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("is disabled for hosted databases and production", async () => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    const { POST } = await import("./route");
    expect((await POST(request(body))).status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("requires matching origin and proper reviewer parameters", async () => {
    const { POST } = await import("./route");
    expect((await POST(request(body, "https://untrusted.invalid"))).status).toBe(403);
    expect((await POST(request({ ...body, reason: "short" }))).status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("records a reviewed decision through an exact pending-only update", async () => {
    const { POST } = await import("./route");
    const response = await POST(request(body));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, status: "reviewed" });
    const [membershipUrl] = vi.mocked(fetch).mock.calls[0];
    expect(String(membershipUrl)).toContain("/rlg_operator_memberships?");
    const [url, options] = vi.mocked(fetch).mock.calls[1];
    expect(String(url)).toContain("/business_intake_leads?id=eq." + id + "&status=eq.new");
    expect((options as RequestInit).method).toBe("PATCH");
    expect(JSON.parse(String((options as RequestInit).body))).toMatchObject({
      reviewed_business_id: business, reviewed_by: actor, reviewer_id: actor, status: "reviewed",
    });
  });

  it("rejects forged, expired and missing synthetic identity assertions", async () => {
    const { POST } = await import("./route");
    const missing = request(body); missing.headers.delete("x-rlg-qa-operator-assertion");
    expect((await POST(missing)).status).toBe(403);
    const forged = request(body); forged.headers.set("x-rlg-qa-operator-assertion", "forged.abc");
    expect((await POST(forged)).status).toBe(403);
    const expired = request(body);
    expired.headers.set("x-rlg-qa-operator-assertion", assertion(actor, Math.floor(Date.now()/1000)-30));
    expect((await POST(expired)).status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a reviewer who is revoked or assigned the auditor role", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true, json: async () => [{ operator_id: actor, role: "auditor", active: true }],
    }));
    const { POST } = await import("./route");
    expect((await POST(request(body))).status).toBe(403);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true, json: async () => [{ operator_id: actor, role: "reviewer", active: false }],
    }));
    expect((await POST(request(body))).status).toBe(403);
  });

  it("rejects absent or already processed applications without success claims", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => [{ operator_id: actor, role: "reviewer", active: true }] })
      .mockResolvedValue({ ok: true, json: async () => [] }));
    const { POST } = await import("./route");
    expect((await POST(request(body))).status).toBe(409);
  });
});
