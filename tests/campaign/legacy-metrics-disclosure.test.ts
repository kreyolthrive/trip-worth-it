import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("legacy metrics are not verified rewards evidence", () => {
  const source = readFileSync(join(process.cwd(), "app/internal/pilot-metrics/page.tsx"), "utf8");

  it("labels client-derived statistics as unverified", () => {
    expect(source).toContain("Legacy telemetry is not a driver rewards report");
    expect(source).toContain("not a verified funnel");
    expect(source).toContain("Verified placement events require independent assignment checks");
  });

  it("does not rank drivers using self-reported identities", () => {
    expect(source).not.toContain('countBy(events, "driver_slug")');
    expect(source).not.toContain('title="Top Drivers"');
  });
});
