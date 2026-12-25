import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Only CSV-safe basic strings are used in this discovery queue. */
const csv = readFileSync(join(process.cwd(), "research/hidden-gems/candidates-2026-12-25.csv"), "utf8");
function parseCsvLine(line: string) {
  const matches = [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)];
  return matches.map((match) => match[1].replace(/""/g, '"'));
}
const [header, ...lines] = csv.trim().split("\n");
const fields = header.split(",");
const records = lines.map((line) => {
  const values = parseCsvLine(line);
  if (values.length !== fields.length) throw new Error("Hidden Gems candidate CSV has inconsistent columns");
  return Object.fromEntries(fields.map((field, index) => [field, values[index]]));
});

describe("unqualified hidden gem research queue", () => {
  it("contains traceable named candidate rows in both pilot counties", () => {
    expect(records.length).toBeGreaterThan(0);
    expect(records.some((row) => row.county === "Miami-Dade")).toBe(true);
    expect(records.some((row) => row.county === "Broward")).toBe(true);
    expect(new Set(records.map((row) => row.id)).size).toBe(records.length);
  });

  it("does not auto-publish unverified candidates or fabricate editorial scores", () => {
    for (const row of records) {
      expect(["research_candidate", "hold_pending_inspection_followup"]).toContain(row.status);
      expect(row.ownership_verified).toBe("false");
      expect(row.operating_verified).toBe("false");
      expect(row.editorial_approved).toBe("false");
      expect(row.pilot_partner).toBe("false");
      expect(row.overall_score).toBe("");
      for (const field of ["quality_score","visibility_score","uniqueness_score","experience_score","rider_fit_score"]) {
        expect(row[field]).toBe("");
      }
    }
  });

  it("does not use popularity or marketing budget guesses as editorial approval", () => {
    expect(records.every((row) => row.marketing_budget_confirmed === "false")).toBe(true);
    expect(records.every((row) => row.owner_contacted === "false")).toBe(true);
  });
});
