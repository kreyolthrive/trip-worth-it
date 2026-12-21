import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("approved-business resolution for actions", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("SUPABASE_URL", "https://qa.example");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "qa-only-placeholder");
    vi.stubEnv("RLG_ENVIRONMENT", "pilot");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async (input: string) => {
      if (String(input).includes("/rest/v1/rlg_businesses")) {
        return {ok:true,json:async()=>[]};
      }
      if (String(input).includes("/rest/v1/rpc/rlg_record_business_action_with_referral")) {
        return {ok:true,json:async()=>[{action_id:"synthetic-action",referral_id:null,attribution_token:null}]};
      }
      throw new Error("Unexpected external request");
    }));
  });
  afterEach(() => {
    vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks();
  });
  it("requires approved evidence when resolving the canonical business", async () => {
    const { POST } = await import("./route");
    const response = await POST(new Request("https://qa.example/api/business-actions", {
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({businessSlug:"unapproved-merchant",actionType:"business_click"}),
    }));
    expect(response.status).toBe(200);
    const calls = vi.mocked(fetch).mock.calls;
    const businessRequest = new URL(String(calls[0][0]));
    expect(businessRequest.searchParams.get("is_active")).toBe("eq.true");
    expect(businessRequest.searchParams.get("select")).toContain("rlg_business_verification_evidence!inner(id)");
    expect(businessRequest.searchParams.get("rlg_business_verification_evidence.status")).toBe("eq.approved");
    const rpc = calls.find(([url]) => String(url).includes("/rpc/rlg_record_business_action_with_referral"));
    expect(rpc).toBeTruthy();
    const payload = JSON.parse(String((rpc![1] as RequestInit).body));
    expect(payload.p_business_id).toBeNull();
  });
});
