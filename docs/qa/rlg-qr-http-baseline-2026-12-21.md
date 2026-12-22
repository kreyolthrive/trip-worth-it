# Rider Local Guide — Locked local QR HTTP QA baseline

**Date:** 2026-12-21, America/New_York
**Source:** User-provided terminal transcript from a Mac Colima run against commit `02bf1a6` on draft PR #11.
**Scope:** Disposable PostgreSQL 17 + PostgREST v16.5 + Next.js, synthetic drivers and synthetic merchant, loopback-only ports. No hosted network, real merchant authorization, transactions or financial rewards.

## Accepted evidence

- `npm run build` previously passed at `57202fe`: 80/80 Vitest tests, ESLint 0 errors / 3 warnings, successful TypeScript and Next.js build. SQL-only test changes afterward were not part of that build.
- `bash tests/http/run-local-postgrest-e2e.sh` at `02bf1a6` **PASSED** with explicit exit code **0**.
- Disposable fixture and placement migrations replayed, followed by the latest-review local patch.
- Anonymous placement read denied; invalid QR and unknown merchant returned 404.
- Placement issued through PostgREST; assignment and driver readable; QR scan 303, Secure HttpOnly signed cookie; repeated scan yielded one persisted raw-scan event.
- Forged driver parameter and arbitrary destination URL did not claim placement credit.
- Signed outbound business redirect and idempotent persisted click passed.
- New event for a merchant with newly rejected review status was denied by the authoritative event trigger; reinstatement allowed subsequent journey.
- Reassignment invalidated old driver proof; newly effective replacement assignment scanned successfully and earned separately attributed QA evidence.
- Placement revocation blocked new QR scans and attribution; four prior QA events were preserved.
- Test cleanup left **zero** `rlg-e2e-` Docker containers.

## Non-claims / unresolved gates

- This is a fixed acceptance baseline **only for synthetic, disposable local HTTP E2E**. Do not relabel it production or independent security approval.
- Full historical Supabase migrations, hosted RLS/Auth/SSO, real-device HTTPS, partner permission and non-synthetic passenger journey remain unverified.
- The latest-review correction is currently a **local QA patch**, not a reviewed forward production migration.
- Static passenger directory and outbound navigation use a public catalog; they must not imply active merchant approval without checking the authoritative view.
- GitHub Actions CI is separately blocked by account billing; no successful CI execution is claimed.
- Draft PR #11 remains unmerged; production unchanged.

## Required continuation

Do not repeat the passing local positive-path test without a code change impacting that path or a concrete regression reason. Next engineering priority: **passenger listing labels and merchant eligibility must reflect current verified approval, while preserving free, explicitly unclaimed directory discovery**. Then add tests for approved → rejected → reapproved passenger behavior and independent security review.

## December 21 later build gate (user Mac)

At `6c580bd`, user ran `npm run build`: **19/19** test files, **83/83** tests passed, ESLint **0 errors / 3 warnings**, TypeScript and Next.js 16.5.3 build passed; **19/19** static pages generated. This confirms the passenger approval-label changes built cleanly, but **not** yet the subsequently authored real-HTTP passenger approval/revocation/reinstatement assertions. Those tests are next and must run after rebuilding the newer source.

## December 21 passenger publication HTTP acceptance — PASSED

**User Mac branch HEAD:** `5fdaf61`; **run:** `npm run build` then `bash tests/http/run-local-postgrest-e2e.sh`; **exit code:** `0`. Cleanup: `docker ps -a --filter "name=rlg-e2e-"` showed zero remaining disposable containers.

- 19/19 Vitest files, **83/83 tests passed**. ESLint 0 errors, 3 previously identified warnings; TypeScript and Next.js 16.5.3 build completed, including 19/19 static pages.
- Disposable PostgreSQL 17 + PostgREST + Next.js started and replayed the minimal fixture, two placement migrations and the local latest-review patch.
- Real HTTP `/miami?view=all` returned 200: approved merchant label visible; independent public discovery still available.
- After a newer `rejected` review, passenger directory returned 200 without approved-merchant claim; a fresh business-action event was rejected by the authoritative database trigger.
- After a newer `approved` review, passenger directory returned 200 with approved-merchant claim restored.
- Prior QR positive-path, forged-driver, replay/deduplication, reassignment, placement revocation and ledger preservation assertions also all passed.
- No hosted changes, production deployment, payments, driver payouts or real passenger/partner approvals occurred.

**Acceptance:** synthetic local passenger publication/revocation/reinstatement HTTP integration **PASS**, now locked alongside QR attribution baseline. Do not rerun without a related code change or specific regression reason.

**Still NO-GO:** complete historical migration replay, real hosted authorization/RLS/SSO/HTTPS, independently approved forward migration, independent security review, GitHub Actions billing restriction.
