import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const extractor = readFileSync(join(root, "tests/db/extract-structural-baseline.mjs"), "utf8");
const runner = readFileSync(join(root, "tests/db/run-historical-migration-replay.sh"), "utf8");
const snapshot = readFileSync(join(root, "supabase/schema-snapshots/20260819145556_remote_schema.sql"), "utf8");

describe("historic foundational schema diagnostic boundary", () => {
  it("ties the eight-table extraction to the authenticated historical snapshot", () => {
    for (const name of ["rlg_businesses", "drivers", "business_intake_leads", "business_actions",
      "business_impressions", "driver_earnings", "local_discovery_events", "pilot_events"]) {
      expect(snapshot).toContain(`"public"."${name}"`);
      expect(extractor).toContain(`"${name}"`);
    }
    expect(extractor).toContain("tableMatches.length !== approved.size");
    expect(extractor).toContain("constraint inventory changed");
    expect(extractor).toContain('writeFileSync(output, structural, { flag: "wx", mode: 0o600 })');
  });

  it("never carries historical broad grants, owners, or policies into structural probe", () => {
    expect(snapshot).toContain('GRANT ALL ON TABLE "public"."rlg_businesses" TO "anon"');
    expect(extractor).toContain("Rejected unsafe authorization DDL");
    expect(extractor).toContain('REVOKE ALL ON TABLE');
    expect(extractor).not.toContain("process.env.SUPABASE");
    expect(extractor).not.toContain("supabase db push");
  });

  it("requires an explicit diagnostic opt-in and preserves blank replay default", () => {
    expect(runner).toContain('RLG_STRUCTURAL_BASELINE_DIAGNOSTIC:-');
    expect(runner).toContain('== "1"');
    expect(runner).toContain('extract-structural-baseline.mjs');
    expect(runner).toContain('DIAGNOSTIC STRUCTURE ONLY: NOT SUPABASE VERIFIED');
    expect(runner).toContain('BLOCKED: first unreplayable migration');
    expect(runner).toContain("trap cleanup EXIT");
  });
});
