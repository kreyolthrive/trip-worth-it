import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const api = readFileSync(join(process.cwd(), "app/internal/api/business-reviews/route.ts"), "utf8");
const fixture = readFileSync(join(process.cwd(), "tests/db/rlg-pr10-local-fixture.sql"), "utf8");
const page = readFileSync(join(process.cwd(), "app/internal/pilot-review-qa/page.tsx"), "utf8");

describe("audited business decision pilot boundary", () => {
  it("refuses hosted review actions and cross-site writes", () => {
    expect(api).toContain('process.env.RLG_ENVIRONMENT === "preview"');
    expect(api).toContain("I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA");
    expect(api).toContain('request.headers.get("host")');
    expect(api).toContain('origin !== "http://" + host');
    expect(api).toContain('request.headers.get("sec-fetch-site") === "cross-site"');
    expect(api).toContain('status=eq.new');
    expect(page).toContain("QA review actions are unavailable outside disposable localhost.");
  });
  it("makes decisions single-transition, server-audited, without automatic publication", () => {
    expect(fixture).toContain("create table public.rlg_business_intake_review_audit");
    expect(fixture).toContain("before update on public.business_intake_leads");
    expect(fixture).toContain("old.status <> 'new'");
    expect(api).not.toContain("rlg_business_verification_evidence");
    expect(api).not.toContain('method: "DELETE"');
    expect(api).toContain('Review already processed or not found');
  });
});
