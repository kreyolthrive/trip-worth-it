import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("recommendation publication gate", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("SUPABASE_URL", "https://qa.example");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "qa-only-placeholder");
    vi.stubEnv("RLG_ENVIRONMENT", "preview");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [],
    }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("requires approved evidence rather than only is_verified", async () => {
    const { POST } = await import("./route");
    const response = await POST(new Request("https://qa.example/api/discovery/recommendations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ latitude: 25.77, longitude: -80.19 }),
    }));
    expect(response.status).toBe(200);
    const mockFetch = vi.mocked(fetch);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const requestedUrl = String(mockFetch.mock.calls[0][0]);
    const url = new URL(requestedUrl);
    expect(url.pathname).toBe("/rest/v1/rlg_businesses");
    expect(url.searchParams.get("is_active")).toBe("eq.true");
    expect(url.searchParams.get("select")).toContain("rlg_business_verification_evidence!inner()");
    expect(url.searchParams.get("rlg_business_verification_evidence.status")).toBe("eq.approved");
    expect(url.searchParams.get("is_verified")).toBeNull();
    expect((await response.json()).recommendations).toEqual([]);
  });
});
