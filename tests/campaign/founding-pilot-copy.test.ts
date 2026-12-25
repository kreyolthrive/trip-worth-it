import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const readPage = (path: string) =>
  readFileSync(join(process.cwd(), path), "utf8");

describe("founding pilot campaign disclosures", () => {
  it("does not promise an unfunded survey incentive or driver income", () => {
    const source = readPage("app/driver-survey/page.tsx");
    expect(source).not.toMatch(/\$5 thank-you|\$25 drawing/);
    expect(source).toContain("No guaranteed income or payouts");
    expect(source).toContain("not confirmed enrollment");
    expect(source).toContain("early, unpaid evaluation pilot, not an earnings program");
  });

  it("does not automatically approve merchant applications", () => {
    const source = readPage("app/business-pilot/page.tsx");
    expect(source).toContain("does not automatically publish");
    expect(source).toContain("independent review and approval");
    expect(source).toContain("No paid placement or transaction commission");
  });
});
