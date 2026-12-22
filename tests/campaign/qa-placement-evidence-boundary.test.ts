import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("QA-only placement report boundary", () => {
  const source = readFileSync(join(process.cwd(), "app/internal/qa-placement-evidence/page.tsx"), "utf8");
  it("requires isolated preview and excludes production", () => {
    expect(source).toContain('process.env.RLG_ENVIRONMENT !== "preview"');
    expect(source).toContain('process.env.VERCEL_ENV === "production"');
    expect(source).toContain('new URL(base).hostname !== ref + ".supabase.co"');
  });
  it("queries server-recorded QA placement events rather than legacy client telemetry", () => {
    expect(source).toContain('"/rest/v1/rlg_placement_events?"');
    expect(source).toContain('is_qa: "eq.true"');
    expect(source).not.toContain("/rest/v1/pilot_events");
    const normalized = source.replace(/\s+/g, " ");
    expect(normalized).toContain("not a measure of real passengers");
    expect(normalized).toContain("not comprehensive");
  });
});
