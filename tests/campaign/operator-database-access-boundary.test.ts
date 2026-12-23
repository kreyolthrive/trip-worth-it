import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const fixture = readFileSync(join(process.cwd(), "tests/db/rlg-pr10-local-fixture.sql"), "utf8");
const runner = readFileSync(join(process.cwd(), "tests/http/run-local-postgrest-e2e.sh"), "utf8");

describe("isolated operator access database boundary", () => {
  it("uses a non-login non-bypass metadata-only role", () => {
    expect(fixture).toContain("create role rlg_qa_auditor nologin nobypassrls");
    expect(fixture).toContain("grant select (id, business_name, category, status, created_at, reviewed_business_id)");
    expect(fixture).toContain("create policy rlg_qa_auditor_read_queue");
    expect(fixture).not.toContain("grant select, update on public.business_intake_leads to rlg_qa_auditor");
  });
  it("checks real SQL permissions and errors when reading contacts or mutating records", () => {
    expect(runner).toContain('set role rlg_qa_auditor;');
    expect(runner).toContain("'owner_name', 'SELECT'");
    expect(runner).toContain("'email', 'SELECT'");
    expect(runner).toContain("'phone', 'SELECT'");
    expect(runner).toContain("'UPDATE'");
    expect(runner).toContain("FAIL auditor was able to select applicant owner name");
    expect(runner).toContain("FAIL auditor was able to issue application UPDATE");
    expect(runner).toContain("FAIL auditor was able to inspect reviewer audit");
  });
});
