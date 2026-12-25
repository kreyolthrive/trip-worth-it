import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("approved-business lead gate", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("SUPABASE_URL", "https://qa.example");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "qa-only-placeholder");
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: string) => {
      if (String(input).includes("/rest/v1/rlg_public_verified_businesses")) {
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
    const business = new URL(String(calls.find(([url]) => String(url).includes("/rlg_public_verified_businesses"))?.[0]));
    expect(business.pathname).toBe("/rest/v1/rlg_public_verified_businesses");
    expect(calls.every(([url]) => !String(url).includes("/rpc/"))).toBe(true);
  });

  it("keeps default-mode lead persistence separate from financial attribution and monetization", async () => {
    vi.stubEnv("RLG_FINANCIAL_OPERATIONS_ENABLED", "false");
    const calls: Array<{ url: string; payload: Record<string, unknown> | null }> = [];
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: string, init?: RequestInit) => {
      const url = String(input);
      const payload = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : null;
      calls.push({ url, payload });
      if (url.includes("/rlg_public_verified_businesses")) {
        return { ok: true, json: async () => [{
          id: "00000000-0000-4000-8000-000000000001",
          slug: "approved-merchant",
          business_name: "Canonical Merchant",
          category: "Food",
        }] };
      }
      if (url.includes("/rest/v1/drivers")) {
        return { ok: true, json: async () => [{
          id: "00000000-0000-4000-8000-000000000002",
          driver_slug: "driver-test",
        }] };
      }
      if (url.includes("/rpc/rlg_submit_qualified_lead")) {
        return { ok: true, json: async () => [{
          lead_id: "00000000-0000-4000-8000-000000000003",
          referral_id: null,
          attributed: false,
          replayed: false,
        }] };
      }
      throw new Error("Unexpected financial RPC: " + url);
    }));

    const { POST } = await import("./route");
    const response = await POST(new Request("https://qa.example/api/local-discovery/leads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        submission_token: "00000000-0000-4000-8000-000000000004",
        attribution_token: "00000000-0000-4000-8000-000000000005",
        business_slug: "approved-merchant",
        business_name: "Untrusted Name",
        category: "Untrusted Category",
        driver_slug: "driver-test",
        customer_name: "Synthetic QA",
        customer_phone: "5550100000",
      }),
    }));
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result).toMatchObject({
      ok: true, attributed: false, financialProcessing: "disabled",
      leadId: "00000000-0000-4000-8000-000000000003",
    });
    const rpcCalls = calls.filter(x => x.url.includes("/rpc/"));
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0].payload).toMatchObject({
      p_business_id: null, p_driver_id: null,
      p_attribution_token: null, p_driver_slug: null,
      p_business_slug: "approved-merchant",
      p_business_name: "Canonical Merchant", p_category: "Food",
    });
  });
});
