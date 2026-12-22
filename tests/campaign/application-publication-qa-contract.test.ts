import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const journey = readFileSync(join(process.cwd(), "tests/http/rlg-local-postgrest-journey.mjs"), "utf8");
const runner = readFileSync(join(process.cwd(), "tests/http/run-local-postgrest-e2e.sh"), "utf8");
const fixture = readFileSync(join(process.cwd(), "tests/db/rlg-pr10-local-fixture.sql"), "utf8");

describe("isolated application-to-publication acceptance contract", () => {
  it("starts without an approved listing and never treats an application as approval", () => {
    expect(runner).toContain('"$FIXTURE_COUNT" != "2:0:0"');
    expect(journey).toContain('assert.equal(intakeRows[0].status,"new"');
    expect(journey).toContain('application must not create a directory listing');
    expect(journey).toContain('application does not authorize publication');
  });

  it("records a distinct reviewer link and approval before passenger publication", () => {
    const submitted = journey.indexOf('const submitted=await fetch(app+"/api/business-intake"');
    const curated = journey.indexOf('await rest("/rlg_businesses",{method:"POST"');
    const linked = journey.indexOf('reviewed_business_id:listingRows[0].id');
    const approved = journey.indexOf('await rest("/rlg_business_verification_evidence"');
    const published = journey.indexOf('const published=await rest(');
    expect([submitted, curated, linked, approved, published].every((n) => n >= 0)).toBe(true);
    expect(submitted).toBeLessThan(curated);
    expect(curated).toBeLessThan(linked);
    expect(linked).toBeLessThan(approved);
    expect(approved).toBeLessThan(published);
    expect(fixture).toContain("reviewed_business_id uuid references public.rlg_businesses(id)");
    expect(fixture).toContain("revoke all on public.business_intake_leads from public, anon, authenticated");
  });
});
