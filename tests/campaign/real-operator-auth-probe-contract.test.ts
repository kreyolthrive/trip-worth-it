import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/internal/api/operator-session/route.ts"), "utf8");
const proxy = readFileSync(join(process.cwd(), "proxy.ts"), "utf8");

describe("real operator identity probe security contract", () => {
  it("is isolated to a distinct hosted preview and read-only", () => {
    expect(route).toContain('process.env.RLG_OPERATOR_SESSION_PROBE === "ISOLATED_PREVIEW_READ_ONLY"');
    expect(route).toContain('process.env.VERCEL_ENV === "preview"');
    expect(route).toContain('ref !== production');
    expect(route).toContain('base === "https://" + ref + ".supabase.co"');
    expect(route).toContain('!process.env.RLG_LOCAL_POSTGREST_QA');
    expect(route).not.toContain('method: "POST"');
    expect(route).not.toContain('method: "PATCH"');
    expect(route).not.toContain('method: "DELETE"');
    expect(proxy).toContain('matcher: ["/internal/:path*"]');
  });
  it("derives identity from Supabase Auth and role from protected membership", () => {
    expect(route).toContain('"/auth/v1/user"');
    expect(route).toContain('"/rest/v1/rlg_operator_memberships?select=operator_id,role,active');
    expect(route).toContain('rows[0]?.operator_id !== operatorId');
    expect(route).toContain('rows[0]?.active !== true');
    // Security restriction applies to code paths, not explanatory comments.
    const executable = route.split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
    expect(executable).not.toContain("user_metadata");
    expect(route).toContain('cache: "no-store"');
  });
});
