# Merchant check-in QA and dependency review — 2026-12-25

Stacked on merchant impact QA commit b68be955372bc8ff9e197009cee1b05049e8ce69. No hosted migration or release approval.

- Disposable DB owner provisions one high-entropy invitation scoped to run, approved business and completed UTC week; only hashes persisted. Grants expire, are revocable, and cannot be issued by the app. Approval is checked again on database insertion. This proves synthetic authorization, not actual business-owner identity.
- Weekly reports are append-only and unique for business/run/week, even across invitations. No customer identifiers; counts overlap and must not be summed as conversions. Blank means unknown, zero means known zero. Satisfaction and willingness answers have independent denominators. Subscription intent is not consent to billing.
- Operator-only dashboard and separate CSV show full completed weeks within a rolling 30-day window. Passenger discovery report stays distinct.
- Run npm run build then bash tests/http/run-local-postgrest-e2e.sh from an isolated checkout. The runner generates synthetic grants, exercises HTTP, and performs direct PostgreSQL readback. Never provision real merchants with this mechanism; hosted merchant identity, scoped role/ownership, audit logging, rate limiting, HTTPS and release controls need separate review.

## Actual dependency audit
Audited the unchanged package-lock.json from the pinned base using npm audit --package-lock-only --json and npm audit --omit=dev --package-lock-only --json. Full audit: 17 packages (2 critical, 4 high, 10 moderate, 1 low). Production-only: 0 reported vulnerabilities. Not a guarantee of safety.

Critical (development graph): cross-spawn 7.0.6, vite 8.0.10. High: brace-expansion 1.1.14 and 5.0.5, browserslist 4.28.2, js-yaml 4.1.1, zod 4.3.6. Moderate: @typescript-eslint/eslint-plugin, parser, type-utils, typescript-estree, utils, @vitest/mocker, minimatch, semver, typescript-eslint, vitest. Low: @babel/core. npm reported fixAvailable for every affected package. No automatic upgrade applied. Build/test tooling can still be exposed to untrusted code or input. Keep dev servers local; do not run untrusted contributions with deployment secrets.

Next: separate dependency remediation branch, review exact lock delta, verify clean install and both audits, run full build and isolated DB integration; do not force-upgrade or approve pilot pending critical/high disposition. Since audit is point-in-time, repeat at release. 
