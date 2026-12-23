import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const good = {
  businessName: "QA Bakery",
  ownerName: "Example Owner",
  email: "owner@example.test",
  category: "Food & Restaurants",
  description: "An independent bakery.",
  preferredCta: "Visit Website",
  consent: true,
};

function post(payload: unknown, headers: Record<string, string> = {}) {
  return new Request("https://qa.example/api/business-intake", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(payload),
  });
}

describe("public business pilot intake safety", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("SUPABASE_URL", "https://qa.example/");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "local-test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 201 }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("rejects oversized JSON before any database write", async () => {
    const { POST } = await import("./route");
    const response = await POST(post({ ...good, notes: "x".repeat(20_000) }));
    expect(response.status).toBe(413);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects malformed or oversized fields before storage", async () => {
    const { POST } = await import("./route");
    const response = await POST(post({ ...good, businessName: "x".repeat(141) }));
    expect(response.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects non-HTTP logo links", async () => {
    const { POST } = await import("./route");
    const response = await POST(post({ ...good, logoOrImageUrl: "javascript:alert(1)" }));
    expect(response.status).toBe(400);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns acknowledgement without disclosing stored owner details", async () => {
    const { POST } = await import("./route");
    const response = await POST(post(good));
    expect(response.status).toBe(202);
    const result = await response.json();
    expect(result).toEqual({ ok: true, status: "received_for_review" });
    expect(JSON.stringify(result)).not.toContain(good.email);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, options] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toBe("https://qa.example/rest/v1/business_intake_leads");
    expect((options as RequestInit).headers).toMatchObject({ Prefer: "return=minimal" });
  });

  it("uses PostgREST root only for explicitly enabled disposable loopback QA", async () => {
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:55442");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "x".repeat(48));
    vi.stubEnv("RLG_LOCAL_POSTGREST_KEY", "x".repeat(48));
    vi.stubEnv("RLG_LOCAL_POSTGREST_QA", "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("VERCEL_ENV", "");
    const { POST } = await import("./route");
    expect((await POST(post(good))).status).toBe(202);
    expect(String(vi.mocked(fetch).mock.calls[0][0]))
      .toBe("http://127.0.0.1:55442/business_intake_leads");
  });

  it("does not enable loopback bypass for any remote host", async () => {
    vi.stubEnv("SUPABASE_URL", "https://preview.example.test");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "x".repeat(48));
    vi.stubEnv("RLG_LOCAL_POSTGREST_KEY", "x".repeat(48));
    vi.stubEnv("RLG_LOCAL_POSTGREST_QA", "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA");
    const { POST } = await import("./route");
    expect((await POST(post(good))).status).toBe(202);
    expect(String(vi.mocked(fetch).mock.calls[0][0]))
      .toBe("https://preview.example.test/rest/v1/business_intake_leads");
  });

  it("acknowledges a local duplicate without leaking contact existence", async () => {
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:55442");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "x".repeat(48));
    vi.stubEnv("RLG_LOCAL_POSTGREST_KEY", "x".repeat(48));
    vi.stubEnv("RLG_LOCAL_POSTGREST_QA", "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false, status: 409, json: async () => ({ code: "23505" }),
    }));
    const { POST } = await import("./route");
    const response = await POST(post(good));
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ ok: true, status: "received_for_review" });
  });

  it("returns a retryable rejection for a local contact quota", async () => {
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:55442");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "x".repeat(48));
    vi.stubEnv("RLG_LOCAL_POSTGREST_KEY", "x".repeat(48));
    vi.stubEnv("RLG_LOCAL_POSTGREST_QA", "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false, status: 400, json: async () => ({ code: "P0001" }),
    }));
    const { POST } = await import("./route");
    const response = await POST(post(good));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("3600");
    expect(await response.json()).toEqual({ error: "Too many submissions. Please try again later." });
  });

  it("does not treat an unexpected storage failure as a duplicate", async () => {
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:55442");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "x".repeat(48));
    vi.stubEnv("RLG_LOCAL_POSTGREST_KEY", "x".repeat(48));
    vi.stubEnv("RLG_LOCAL_POSTGREST_QA", "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false, status: 409, json: async () => ({ code: "42501" }),
    }));
    const { POST } = await import("./route");
    const response = await POST(post(good));
    expect(response.status).toBe(502);
  });

  it("fails closed on unavailable storage", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("private test failure")));
    const { POST } = await import("./route");
    const response = await POST(post(good));
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("private test failure");
  });
});
