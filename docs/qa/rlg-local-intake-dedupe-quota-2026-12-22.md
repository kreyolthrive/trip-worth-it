# Rider Local Guide — Duplicate intake and local abuse gate

**Date:** December 22, 2026. **Scope:** isolated, disposable PostgREST + PostgreSQL HTTP QA. **Status:** draft implementation, acceptance pending.

## Accepted baseline

Owner Mac at `3729bf0` verified **116/116 unit tests across 29 files**, zero lint errors (two previously known image warnings), successful Next.js/TypeScript build, and the full disposable HTTP journey. The prior milestone includes private operations access, audited synthetic approval/rejection, replay protection, publication gating and QR attribution. No real driver/business or hosted environment was involved.

## New acceptance path

1. Submit synthetic QA business `QA synthetic listing` with contact `synthetic-only@example.test`, expect HTTP 202 and one stored record.
2. Resubmit identical normalized business/contact identity with mixed casing and extra spaces, expect the **same** HTTP 202 acknowledgment and **still one** application. Duplicate detection must not leak whether an applicant already exists.
3. Submit two genuinely distinct synthetic business names using that contact, expect two more HTTP 202 acknowledgments and three total rows.
4. Submit a fourth new business with the same contact within 24 hours, expect HTTP 429 with `Retry-After` and **no fourth record**.
5. Continue the audited application review/rejection, separate publication evidence, and entire QR-to-business journey unchanged.

The disposable fixture uses a normalized unique index and a serialized `BEFORE INSERT` PostgreSQL trigger for max three *new* businesses per contact in 24h. The trigger uses `pg_advisory_xact_lock` to prevent concurrent submissions from bypassing the quota. The public API masks a *specific* local unique-index violation (`23505`/409) as the standard 202 acknowledgment and interprets the *specific* local quota exception (`P0001`/400) as HTTP 429. Unexpected storage errors fail closed.

## Important boundaries

This is **not** a production anti-spam system. There is no hosted migration and no live rate limiter: the existing hosted public intake remains unchanged. Identity/contact quotas do not stop botnets rotating contacts or IPs, and can affect legitimate businesses sharing one contact address. Before live onboarding, implement provider/edge IP-aware rate limiting with privacy-sensitive controls, CAPTCHA/challenge where needed, accessibility, abuse monitoring, and a policy for multi-location merchants. A contact quota is an operational tradeoff, not proof of intent.

## Acceptance to run on Mac

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
npm run build
bash tests/http/run-local-postgrest-e2e.sh
```

Expected unit test count: **120 tests across 29 files** (three new intake tests, one source contract). The disposable Docker E2E must pass the new duplicate/quota gate and all existing reviewer, publication and QR checks. No current-run Mac confirmation yet.

**Release remains NO-GO**, PR #11 stays draft and unmerged. No hosted database, paid tools, production QR placement, payouts or merchant billing are authorized.

## Owner Mac acceptance — PASSED at efd329a (December 22, 2026)

Owner ran `npm run build` at `efd329a`: **120/120 Vitest tests passed across 29 files**. ESLint completed with zero errors and two previously observed image optimization warnings; TypeScript and Next.js compiled and generated 18/18 static pages.

The owner also completed the disposable local PostgreSQL 17 + PostgREST + Next.js HTTP journey. Verified: initial synthetic application 202; normalized duplicate 202 without adding a row; second and third distinct applications by the same contact each 202; fourth distinct application 429 with no fourth record; restricted review queue; authenticated and audited review/rejection; separate publication evidence; signed QR attribution, deduplication, reassignment and revocation. Temporary processes, containers and network were removed.

**Milestone accepted: disposable local duplicate and per-contact quota enforcement.** This does not imply production bot detection or hosted rate limiting. No hosted or live system changes, no paid service actions, no merge and no real pilot deployment.

**Next gate:** before receiving real merchant applications, replace temporary basic-auth with durable actor identities/RBAC, validate least-privilege database grants and RLS in a properly isolated non-production environment, reproduce the complete historical migration chain, and implement IP-aware abuse limits accessible to legitimate multi-location merchants. No production release until independent security approval.
