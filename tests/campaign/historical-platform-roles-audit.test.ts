import { readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const path = join(process.cwd(), "tests/db/audit-historical-platform-roles.mjs");
const source = readFileSync(path, "utf8");

describe("historical Supabase platform-role evidence", () => {
  it("reports source-derived role dependencies without changing the database", () => {
    const run = spawnSync(process.execPath, [path], {
      encoding: "utf8", cwd: process.cwd(),
    });
    expect(run.status).toBe(0);
    const report = JSON.parse(run.stdout);
    expect(report.mode).toBe("read-only-repository-audit");
    expect(report.migrations).toBe(8);
    expect(report.requiredManagedRoleNames).toContain("anon");
    expect(report.requiredManagedRoleNames).toContain("service_role");
    expect(report.verifiedFullStack).toBe(false);
    expect(report.release).toBe("NO-GO");
    expect(report.references.some((entry: { file: string }) =>
      entry.file.includes("20260821011059_rlg_atomic_action_referral.sql"))).toBe(true);
  });

  it("does not create managed roles or alter hosted configurations", () => {
    expect(source).not.toContain("CREATE ROLE");
    expect(source).not.toContain("create role");
    expect(source).not.toContain("supabase db push");
    expect(source).not.toContain("SUPABASE_URL");
    expect(source).toContain("readdirSync(dir)");
  });
});
