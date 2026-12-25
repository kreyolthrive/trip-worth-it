#!/usr/bin/env node
// Local-only forensic check of historical platform-role requirements.
// No database connection, no schema mutation and no fabricated roles.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const dir = resolve("supabase/migrations");
const files = readdirSync(dir).filter((p) => /^\d{14}_.+\.sql$/.test(p)).sort();
if (files.length === 0) {
  process.stderr.write("[ROLE AUDIT] BLOCKED: no historical migrations found\n");
  process.exit(1);
}
const references = [];
const roleSet = new Set();
for (const file of files) {
  const sql = readFileSync(resolve(dir, file), "utf8");
  const grants = [...sql.matchAll(/\b(?:grant|revoke)\b[\s\S]*?;/gi)]
    .map(([statement]) => statement)
    .filter((statement) => /\b(?:anon|authenticated|service_role)\b/i.test(statement));
  const roles = [...new Set(grants.flatMap((statement) =>
    [...statement.matchAll(/\b(?:anon|authenticated|service_role)\b/gi)]
      .map(([role]) => role.toLowerCase())
  ))].sort();
  for (const role of roles) roleSet.add(role);
  if (roles.length) references.push({ file, roles, permissionStatements: grants.length });
}
const report = {
  schema: "rlg-historical-platform-role-gap-v1",
  mode: "read-only-repository-audit",
  migrations: files.length,
  requiredManagedRoleNames: [...roleSet].sort(),
  references,
  verifiedFullStack: false,
  release: "NO-GO",
  nextGate: "Replay in a fresh, isolated Supabase CLI full-stack instance with verified managed roles and final RLS/grant review.",
};
process.stdout.write(JSON.stringify(report, null, 2) + "\n");
