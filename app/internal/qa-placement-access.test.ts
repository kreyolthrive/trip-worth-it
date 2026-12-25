import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { proxy, config } from "@/proxy";

function request(credentials?: string) {
  return new NextRequest("http://127.0.0.1:3333/internal/qa-placement-evidence", {
    headers: credentials ? { authorization: "Basic " + Buffer.from(credentials).toString("base64") } : {},
  });
}

describe("internal QA evidence HTTP authentication boundary", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("matches all internal routes and denies unconfigured operator access", () => {
    expect(config.matcher).toContain("/internal/:path*");
    vi.stubEnv("RLG_INTERNAL_USERNAME", "");
    vi.stubEnv("RLG_INTERNAL_PASSWORD", "");
    expect(proxy(request()).status).toBe(503);
  });

  it("rejects missing or incorrect credentials without leaking them", () => {
    vi.stubEnv("RLG_INTERNAL_USERNAME", "rlg-qa-operator");
    vi.stubEnv("RLG_INTERNAL_PASSWORD", "local-qa-placeholder-secret");
    const missing = proxy(request());
    expect(missing.status).toBe(401);
    expect(missing.headers.get("cache-control")).toBe("no-store");
    expect(missing.headers.get("www-authenticate")).toContain("Basic");
    expect(proxy(request("rlg-qa-operator:incorrect")).status).toBe(401);
  });

  it("passes only the configured credentials", () => {
    vi.stubEnv("RLG_INTERNAL_USERNAME", "rlg-qa-operator");
    vi.stubEnv("RLG_INTERNAL_PASSWORD", "local-qa-placeholder-secret");
    const allowed = proxy(request("rlg-qa-operator:local-qa-placeholder-secret"));
    expect(allowed.status).toBe(200);
  });
});
