import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("offline founding pilot release preflight", () => {
  it("reports release NO-GO and requires independent hosted evidence", () => {
    const p = spawnSync(process.execPath, ["scripts/pilot-release-readiness.mjs"], {
      encoding: "utf8",
      cwd: process.cwd(),
      env: { ...process.env, PATH: process.env.PATH ?? "" },
    });
    expect(p.error).toBeUndefined();
    expect(p.status).toBe(0);
    const report = JSON.parse(p.stdout);
    expect(report.schema).toBe("rlg-pilot-release-readiness-v1");
    expect(report.scope).toBe("offline-read-only-no-hosted-access");
    expect(report.release).toBe("NO-GO");
    expect(report.targets).toEqual({
      foundingDrivers: 5,
      foundingBusinesses: 10,
      counties: ["Miami-Dade", "Broward"],
    });
    expect(report.external.length).toBeGreaterThanOrEqual(6);
    expect(report.external.every((item: { status: string }) => item.status === "not-verified")).toBe(true);
    expect(report.local.checks.every((item: { status: string }) => item.status === "pass")).toBe(true);
  });
});
