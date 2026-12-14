import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "../app/go/[businessSlug]/route";
import { miamiPublicCatalog, listBusinessesServingCounty } from "./miamiCatalog";
import { verifyOutboundProof, type OutboundProof } from "./rlgProof";

const SIGNING_KEY = "test-only-merchant-proof-secret-32-plus-characters";

describe("Rider Local Guide: regional rider-to-business integration", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-only-service-role");
    vi.stubEnv("RLG_PROOF_SIGNING_KEY", SIGNING_KEY);
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  function riderClick(slug: string, driver = "driver-miami-001") {
    const url = new URL("https://pilot.example/go/" + slug);
    if (driver) url.searchParams.set("driver", driver);
    return GET(new NextRequest(url), { params: Promise.resolve({ businessSlug: slug }) });
  }

  it("persists a signed, driver-linked business request BEFORE issuing a catalog-only redirect", async () => {
    const recorded: Record<string, unknown>[] = [];
    vi.mocked(fetch).mockImplementation(async (_input, init) => {
      recorded.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(null, { status: 201 });
    });
    const response = await riderClick("the-compere-touch");
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://thecomperetouch.com/");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(recorded).toHaveLength(1);
    const row = recorded[0];
    expect(row.event_type).toBe("cta_click");
    expect(row.business_slug).toBe("the-compere-touch");
    expect(row.driver_slug).toBe("driver-miami-001");
    const metadata = row.metadata as Record<string, unknown>;
    const proof = metadata.proof as OutboundProof;
    expect(metadata.source).toBe("server_redirect");
    expect(verifyOutboundProof(proof, SIGNING_KEY)).toBe(true);
    expect(proof.businessSlug).toBe(row.business_slug);
    expect(proof.driverSlug).toBe(row.driver_slug);
  });

  it("resolves Broward and Miami-Dade from declared served counties", () => {
    const care = miamiPublicCatalog.find(b => b.slug === "the-compere-touch");
    expect(care?.serviceReach).toBe("countywide");
    expect(care?.serviceCounties).toEqual(["Miami-Dade", "Broward"]);
    expect(listBusinessesServingCounty("Broward").some(b => b.slug === care?.slug)).toBe(true);
    expect(listBusinessesServingCounty("Miami-Dade").some(b => b.slug === care?.slug)).toBe(true);
    expect(listBusinessesServingCounty("Miami-Dade").some(b => b.slug === "calusa-coffee-roasters")).toBe(false);
  });

  it("rejects forged/unknown business routes without touching persistence", async () => {
    const response = await riderClick("https:%2F%2Fevil.example");
    expect(response.status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not allow a caller-supplied URL to change the destination", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 201 }));
    const req = new NextRequest("https://pilot.example/go/leader-service?url=https%3A%2F%2Fevil.example&driver=test-driver");
    const response = await GET(req, { params: Promise.resolve({ businessSlug: "leader-service" }) });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://www.leaderservicemiami.com/");
  });

  it("never claims persisted evidence when storage rejects the event", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 503 }));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await riderClick("calusa-coffee-roasters");
    expect(response.status).toBe(307);
    expect(error).toHaveBeenCalled();
    // There is NO stored event in this failure case. Redirect alone isn't merchant proof.
  });

  it("fails closed for merchant proof when the signing key is unavailable", async () => {
    vi.stubEnv("RLG_PROOF_SIGNING_KEY", "");
    vi.mocked(fetch).mockImplementation(async (_input, init) => {
      const row = JSON.parse(String(init?.body)) as {metadata:{proof:unknown}};
      expect(row.metadata.proof).toBeNull();
      return new Response(null, { status: 201 });
    });
    await riderClick("the-compere-touch");
    expect(fetch).toHaveBeenCalledOnce();
  });
});
