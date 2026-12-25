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

  it("waits for database-issued first assignment validity without bypassing guards", () => {
    const issued = journey.indexOf('const initialEffectiveAt=Date.parse(assignmentRows[0].valid_from)');
    const scan = journey.indexOf('const scan=await browser("/p/"+token)');
    expect(issued).toBeGreaterThan(0);
    expect(scan).toBeGreaterThan(issued);
    expect(journey).toContain('assert(initialWait < 5000');
    expect(journey).toContain('setTimeout(resolve,initialWait+25)');
  });

  it("limits disposable applications without exposing whether a contact already applied", () => {
    expect(fixture).toContain("create unique index rlg_intake_identity_unique_qa");
    expect(fixture).toContain("pg_advisory_xact_lock");
    expect(fixture).toContain("if recent_count >= 3 then");
    expect(journey).toContain('status(repeat,202,"normalized duplicate intake safely acknowledged")');
    expect(journey).toContain('status(fourth,429,"fourth same-contact application rate-limited")');
    expect(journey).toContain('sameContactRows.length,3');
  });

  it("audits reviewer decisions, rejects replay, and never publishes rejection candidates", () => {
    expect(journey).toContain('status(unauthReview,401,"unauthenticated review forbidden")');
    expect(journey).toContain('assert([403,404].includes(crossOrigin.status)');
    expect(journey).toContain('status(replay,409,"replayed QA review forbidden")');
    expect(journey).toContain('assert.equal(audit.length,1,"exactly one atomic reviewer audit row recorded")');
    expect(journey).toContain('assert.equal(rejectedAudit[0].new_status,"rejected")');
    expect(journey).toContain('rejected applicant cannot create a directory listing');
    expect(fixture).toContain("rlg_business_intake_review_audit");
    expect(fixture).toContain("old.status <> 'new'");
  });

  it("records a distinct reviewer link and approval before passenger publication", () => {
    const submitted = journey.indexOf('const submitted=await fetch(app+"/api/business-intake"');
    const curated = journey.indexOf('await rest("/rlg_businesses",{method:"POST"');
    const linked = journey.indexOf('businessId:listingRows[0].id');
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
