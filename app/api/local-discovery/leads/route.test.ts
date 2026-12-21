import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("approved-business lead gate", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("SUPABASE_URL", "https://qa.example");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "qa-only-placeholder");
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: string) => {
      if (String(input).includes("/rest/v1/rlg_businesses")) {
        return { ok: true, json: async () => [] };
      }
      if (String(input).includes("/rest/v1/drivers")) {
        return { ok: true, json: async () => [] };
      }
      throw new Error("Unexpected RPC call");
    }));
  });

  afterEach(() => {
    vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks();
  });

  it("rejects an unapproved merchant before lead or monetization persistence", async () => {
    const { POST } = await import("./route");
    const response = await POST(new Request("https://qa.example/api/local-discovery/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        submission_token: "6d50d704-8bb7-4b8b-9a89-d44f885549cb",
        business_slug: "not-approved",
        business_name: "Not Approved",
        category: "Food",
        customer_name: "Synthetic QA",
        customer_phone: "5550100000",
      }),
    }));
    expect(response.status).toBe(404);
    const calls = vi.mocked(fetch).mock.calls;
    const business = new URL(String(calls.find(([url]) => String(url).includes("/rlg_businesses"))?.[0]));
    expect(business.searchParams.get("is_active")).toBe("eq.true");
    expect(business.searchParams.get("select")).toContain("rlg_business_verification_evidence!inner()");
    expect(business.searchParams.get("rlg_business_verification_evidence.status")).toBe("eq.approved");
    expect(calls.every(([url]) => !String(url).includes("/rpc/"))).toBe(true);
  });
});
