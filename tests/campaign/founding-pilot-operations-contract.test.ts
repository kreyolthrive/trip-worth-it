import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/internal/pilot-operations/page.tsx"), "utf8");
const journey = readFileSync(join(process.cwd(), "tests/http/rlg-local-postgrest-journey.mjs"), "utf8");

describe("founding pilot operator workspace boundary", () => {
  it("stays internal, dynamic, preview-only and read-only", () => {
    expect(source).toContain('export const dynamic = "force-dynamic"');
    expect(source).toContain('process.env.RLG_ENVIRONMENT !== "preview"');
    expect(source).toContain('process.env.VERCEL_ENV === "production"');
    expect(source).toContain('No isolated preview data source configured.');
    expect(source).toContain('cache: "no-store"');
    expect(source).not.toContain('method: "POST"');
    expect(source).not.toContain('method: "PATCH"');
    expect(source).not.toContain('method: "DELETE"');
  });
  it("keeps application contact details and unverified enrollments out of the workspace", () => {
    expect(source).not.toContain('select=*&');
    expect(source).toContain("Contact information, QR tokens and credentials are deliberately excluded");
    expect(source).toContain("not live enrollments");
    expect(source).toContain("This page cannot approve, reject or publish listings");
  });
  it("requires real HTTP operator authorization and checks pending versus approved queue", () => {
    expect(journey).toContain('status(forbidden,401,"anonymous pilot operations denied")');
    expect(journey).toContain('status(wrong,401,"wrong operator credentials denied")');
    expect(journey).toContain('status(emptyOps,200,"authorized founding pilot operations")');
    expect(journey).toContain('pendingOpsHtml.includes("Not approved")');
    expect(journey).toContain('approvedOpsHtml.includes("Approved listing")');
    expect(journey).toContain('!pendingOpsHtml.includes("synthetic-only@example.test")');
  });

  it("presents two independent readiness checklists and publication state", () => {
    expect(source).toContain("Driver readiness checklist");
    expect(source).toContain("Business readiness checklist");
    expect(source).toContain("Awaiting review");
    expect(source).toContain("Reviewed and published");
    expect(source).toContain("No real vehicle QR deployment");
  });
});
