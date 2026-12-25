import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("legacy driver navigation", () => {
  it("opens discovery without trusting the driver or query string in Vercel Preview", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("RLG_ENVIRONMENT", undefined);
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    const response = await GET(new Request("https://preview.example/d/legacy-driver?driver=forged&utm_source=old"), {params:Promise.resolve({driverSlug:"legacy-driver"})});
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://preview.example/discover");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("does not alter existing production legacy navigation", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("RLG_ENVIRONMENT", "preview");
    const fetcher = vi.fn().mockResolvedValue(new Response(null,{status:200}));
    vi.stubGlobal("fetch", fetcher);
    const response=await GET(new Request("https://production.example/d/legacy-driver"),{params:Promise.resolve({driverSlug:"legacy-driver"})});
    expect(new URL(response.headers.get("location")!).pathname).toBe("/miami");
    expect(new URL(response.headers.get("location")!).searchParams.get("driver")).toBe("legacy-driver");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
