import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const runner = readFileSync(
  join(process.cwd(), "tests/db/run-historical-migration-replay.sh"), "utf8"
);

describe("historical migration replay release gate", () => {
  it("refuses hosted credentials and remote Docker before starting a database", () => {
    expect(runner).toContain("Refusing remote Docker");
    expect(runner).toContain("Refusing non-local Docker context");
    expect(runner).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(runner).toContain("DATABASE_URL");
    expect(runner).toContain("Refusing repository dotenv");
    expect(runner).toContain("postgres:17");
  });

  it("applies every ordered versioned SQL migration without injecting QA fixtures", () => {
    expect(runner).toContain("find supabase/migrations");
    expect(runner).toContain("LC_ALL=C sort");
    expect(runner).toContain('"\u0024{MIGRATIONS[@]}"');
    expect(runner).toContain("ON_ERROR_STOP=1");
    expect(runner).not.toContain("rlg-pr10-local-fixture.sql");
    expect(runner).not.toContain("rlg-publication-latest-review-local-patch.sql");
  });

  it("fails at the first replay gap and cannot approve hosted security", () => {
    expect(runner).toContain("BLOCKED: first unreplayable migration");
    expect(runner).toContain("Supabase CLI full-stack replay");
    expect(runner).toContain("Release remains NO-GO.");
    expect(runner).toContain("trap cleanup EXIT");
    expect(runner).not.toContain("supabase db push");
  });
});
