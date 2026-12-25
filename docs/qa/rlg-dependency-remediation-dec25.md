# Rider Local Guide — dependency remediation QA (2026-12-25)

Base: PR #15 commit `f8af39a0d2c2eed5378f377363c5cce504efa474`. This draft is stacked on the merchant QA branch, not main. No production deployment, credentials, schema or product change.

## Actual results (Node 24.24.0, npm 11.21.3)
- Exact base lock Git blob b8f1c2b5625ae3e8e7f90eaa8b6be2070a6e3580: full audit 17 (2 critical, 4 high, 10 moderate, 1 low); production-only audit 0.
- Candidate lock Git blob 12e9d85efcf5d762648763723624e7f25c700cde: independent full and production-only npm audits each exit 0, zero findings.
- npm ci --ignore-scripts --no-audit --no-fund: exit 0; 395 packages installed. npm ls --all --json: exit 0. Vite module loaded and Vitest CLI started on glibc Linux.
- package.json unchanged. Next 16.5.3, React and React DOM 19.2.4 unchanged. 82 existing lock entries changed version, 7 added, 0 removed; 3 shared non-dev-marked transitive version changes (caniuse-lite, nanoid, tslib). No new direct or non-dev-marked lock entries. All changed resolved package URLs are npm registry URLs and have integrity.
- Fixed packages include cross-spawn 7.1.2, Vite 8.1.7, Vitest 4.1.12, TypeScript ESLint 8.77.0, brace-expansion 1.1.22 / nested patched version, browserslist 4.30.0, js-yaml 4.3.3, Zod 4.6.7, @babel/core 7.29.21.

## Why this exact lock
Ran npm audit fix --package-lock-only --ignore-scripts --no-fund without force in a disposable workspace. Its first zero-audit candidate used Vite 8.4.6 but npm ls flagged a nested optional musl lightningcss version mismatch due to Tailwind's pinned lightningcss 1.32.0. Chose audited Vite 8.1.7 (temporary local override, then removed), regenerated the lock with original package.json, and ran npm dedupe --package-lock-only --ignore-scripts --no-audit --no-fund. The final lock shares lightningcss 1.32.0 and clean-install dependency tree passes; no override or new direct dependency committed. Dedupe emitted a peer warning for optional WASM tooling, but final install and npm ls passed on this platform. Actual macOS/native platform install still requires QA.

## Release validation
Run npm ci, npm audit --audit-level=low, npm audit --omit=dev --audit-level=low, npm ls --all, npm run build, and bash tests/http/run-local-postgrest-e2e.sh from a disposable checkout without hosted credentials. Audit is point-in-time, not proof of absence of vulnerabilities. The full Next.js Preview build, real local PostgreSQL merchant check-in + reports, hosted merchant identity/permissions, real mobile QR and separate pilot authorization remain gates. No billing/reward activation.
