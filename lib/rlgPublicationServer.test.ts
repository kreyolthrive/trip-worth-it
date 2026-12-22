import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

describe("current pilot merchant publication authority", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("SUPABASE_URL", "https://qa.example");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "qa-only-placeholder");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  it("reads only slugs returned by the current approved-publication view", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true, json: async () => [{ slug: "approved-cafe" }],
    });
    vi.stubGlobal("fetch", fetchMock);
    const { getCurrentlyApprovedPilotSlugs } = await import("./rlgPublicationServer");
    const slugs = await getCurrentlyApprovedPilotSlugs();
    expect(slugs.has("approved-cafe")).toBe(true);
    expect(slugs.has("revoked-cafe")).toBe(false);
    const request = new URL(String(fetchMock.mock.calls[0][0]));
    expect(request.pathname).toBe("/rest/v1/rlg_public_verified_businesses");
    expect(request.searchParams.get("select")).toBe("slug");
    expect(fetchMock.mock.calls[0][1].cache).toBe("no-store");
  });
  it("fails closed when approval service is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const { getCurrentlyApprovedPilotSlugs } = await import("./rlgPublicationServer");
    expect((await getCurrentlyApprovedPilotSlugs()).size).toBe(0);
  });
  it("never trusts missing database configuration", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { getCurrentlyApprovedPilotSlugs } = await import("./rlgPublicationServer");
    expect((await getCurrentlyApprovedPilotSlugs()).size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
