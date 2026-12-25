#!/usr/bin/env node
/**
 * Rider Local Guide - offline, read-only pilot release preflight.
 *
 * This intentionally cannot approve a release. It validates a documented
 * list of hard prerequisites and emits machine-readable blockers without
 * reading secrets or contacting hosted services.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = (path) => readFileSync(resolve(root, path), "utf8");
const exists = (path) => existsSync(resolve(root, path));
const failures = [];
const checks = [];
function check(name, success, reason) {
  checks.push({ name, status: success ? "pass" : "blocked", ...(success ? {} : { reason }) });
  if (!success) failures.push(name);
}
const manifest = JSON.parse(read("package.json"));
const lock = exists("package-lock.json") ? JSON.parse(read("package-lock.json")) : null;
check("npm-lockfile", !!lock && lock.lockfileVersion === 3 &&
  lock.packages?.[""]?.name === manifest.name,
  "Commit a compatible npm package-lock.json and install with npm ci.");
check("operator-auth-code", exists("app/internal/api/operator-session/route.ts"),
  "Preview Auth probe not committed.");
const session = exists("app/internal/api/operator-session/route.ts")
  ? read("app/internal/api/operator-session/route.ts") : "";
check("preview-gate-disabled-unless-explicit", session.includes('ISOLATED_PREVIEW_READ_ONLY') &&
  session.includes('ref !== production') && session.includes('"/auth/v1/user"'),
  "No verified isolated read-only preview identity probe.");
check("local-auditor-permission-tests", exists("tests/campaign/operator-database-access-boundary.test.ts"),
  "Local SQL auditor negative tests missing.");
check("independent-publication-evidence", exists("docs/qa/rlg-publication-latest-review-local-patch.sql"),
  "Local approved-publication fixture missing.");
const migrations = exists("supabase/migrations")
  ? readdirSync(resolve(root, "supabase/migrations")).filter((n) => /^\d{14}_.+\.sql$/.test(n)).sort()
  : [];
check("versioned-migrations-present", migrations.length > 0,
  "No versioned migrations found.");

const operatorRoles = ["auditor", "reviewer", "approver"];
const required = [
  "real-idp-session-verified",
  "protected-hosted-membership-and-rls-verified",
  "historical-migrations-replayed",
  "independent-security-signoff",
  "real-device-qr-and-driver-consent",
  "dev-dependency-advisories-triaged"
];

// Never allow flags, env vars or checklists to turn unverified external gates
// green. Those require externally reviewed evidence from a separate process.
const external = required.map((name) => ({
  name, status: "not-verified", reason: "Requires independent evidence outside this offline preflight."
}));
const result = {
  schema: "rlg-pilot-release-readiness-v1",
  generatedAt: new Date().toISOString(),
  scope: "offline-read-only-no-hosted-access",
  targets: { foundingDrivers: 5, foundingBusinesses: 10, counties: ["Miami-Dade", "Broward"] },
  operatorRoles,
  local: { checks, migrationFileCount: migrations.length },
  external,
  release: "NO-GO",
  disclaimer: "Local checks cannot approve production, money movement or passenger QR deployment."
};
process.stdout.write(JSON.stringify(result, null, 2) + "\n");
if (failures.length) process.exitCode = 1;
