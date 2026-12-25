import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const ref = "abcdefghijklmnopqrst";
const prod = "zyxwvutsrqponmlkjihg";
const id = "33333333-3333-4333-8333-333333333333";
function request(token = "a".repeat(50)) {
  return new NextRequest("https://preview.example.test/internal/api/operator-session", {
    headers: { "x-rlg-operator-access-token": token },
  });
}

describe("preview-only real operator session verification", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("RLG_OPERATOR_SESSION_PROBE", "ISOLATED_PREVIEW_READ_ONLY");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("RLG_ENVIRONMENT", "preview");
    vi.stubEnv("RLG_PREVIEW_SUPABASE_REF", ref);
    vi.stubEnv("RLG_PRODUCTION_SUPABASE_REF", prod);
    vi.stubEnv("SUPABASE_URL", "https://" + ref + ".supabase.co");
    vi.stubEnv("RLG_PREVIEW_PUBLISHABLE_KEY", "sb_publishable_preview_test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "q".repeat(64));
    vi.stubEnv("RLG_LOCAL_POSTGREST_QA", "");
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id }) })
      .mockResolvedValue({ ok: true, json: async () => [{ operator_id: id, role: "reviewer", active: true }] }));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is disabled without explicit preview enrollment", async () => {
    vi.stubEnv("RLG_OPERATOR_SESSION_PROBE", "");
    const { GET } = await import("./route");
    expect((await GET(request())).status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects a production ref or mismatched host before contacting Auth", async () => {
    vi.stubEnv("RLG_PRODUCTION_SUPABASE_REF", ref);
    const { GET } = await import("./route");
    expect((await GET(request())).status).toBe(503);
    vi.stubEnv("RLG_PRODUCTION_SUPABASE_REF", prod);
    vi.stubEnv("SUPABASE_URL", "https://untrusted.example.test");
    expect((await GET(request())).status).toBe(503);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("requires a bearer token and validates identity with Auth, not client IDs", async () => {
    const { GET } = await import("./route");
    expect((await GET(request("invalid"))).status).toBe(401);
    expect(fetch).not.toHaveBeenCalled();
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ operatorId: id, role: "reviewer", access: "read-only-identity-probe" });
    expect(response.headers.get("cache-control")).toContain("no-store");
    const [authUrl, authOptions] = vi.mocked(fetch).mock.calls[0];
    expect(authUrl).toBe("https://" + ref + ".supabase.co/auth/v1/user");
    expect((authOptions as RequestInit).headers).toMatchObject({ Authorization: "Bearer " + "a".repeat(50) });
    const [membershipUrl] = vi.mocked(fetch).mock.calls[1];
    expect(String(membershipUrl)).toContain("operator_id=eq." + id);
  });

  it("denies deactivated and mismatched members", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id }) })
      .mockResolvedValue({ ok: true, json: async () => [{ operator_id: id, role: "reviewer", active: false }] }));
    const { GET } = await import("./route");
    expect((await GET(request())).status).toBe(403);
  });

  it("rejects invalid Auth subjects and never looks up membership", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "not-a-uuid" }) }));
    const { GET } = await import("./route");
    expect((await GET(request())).status).toBe(401);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
