# Rider Local Guide — Supabase managed-role migration blocker

**Date:** December 23, 2026. **Status:** diagnostic evidence collected, full-stack replay pending. **Production release:** NO-GO.

## Owner-verified evidence

At `61ec41b`, owner Mac passed 142/142 tests across 36 files, zero ESLint errors (two existing image optimization warnings), TypeScript and Next.js build. The disposable diagnostic PostgreSQL 17 migration runner derived **8 historical tables, 16 constraints, and 29 indexes** from the August 19 schema snapshot while excluding the historical `GRANT ALL` statements.

The structural diagnostic successfully applied the first versioned migration, `20260820180222_rlg_monetization_foundation.sql`. It stopped on the second migration:

```
supabase/migrations/20260821011059_rlg_atomic_action_referral.sql
ERROR: role "anon" does not exist
```

The runner cleaned up the temporary Docker database and network. This is an environmental dependency of using vanilla PostgreSQL rather than proof of a broken Supabase migration.

## Confirmed SQL boundary

The second migration creates `public.rlg_record_business_action_with_referral` and explicitly:
- revokes function execution from `PUBLIC`, `anon`, and `authenticated`;
- grants function execution to `service_role` only.

Those role names belong to a real Supabase Postgres environment, not a default PostgreSQL 17 image. We should **not** invent or grant extra privileges to synthetic `anon`, `authenticated` or `service_role` accounts simply to force a pass. The original structural baseline also requires independent RLS and privilege evaluation.

## Latest implementation (pending Mac verification)

Added `tests/db/audit-historical-platform-roles.mjs`, a read-only repository scanner that lists the managed role names referenced by role-related `GRANT` and `REVOKE` statements in the eight historical migration files and reports the affected filenames. The report is explicitly `verifiedFullStack: false` and `release: NO-GO`. Added a contract test to assert the scanner cannot mutate a database or mark the system ready.

The role audit provides an **inventory**, not proof of migration replay or server authorization. A correct next full-stack gate is an isolated, unlinked local Supabase CLI instance with separate ports and disposable synthetic data, then:
1. Replay the recovered, security-reviewed foundational structure and all eight migrations.
2. Inspect actual managed-role grants, default privileges, row security policies and exposed RPC permissions, especially `rlg_record_business_action_with_referral`.
3. Reject privilege broadening and confirm an unprivileged actor cannot read applicant contact information, issue review decisions, or trigger monetization activity.
4. Independently verify the real operator identity and reviewer/approver separation before any hosted write.

## Mac verification

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
node tests/db/audit-historical-platform-roles.mjs
npm run build
```

Expected full unit count **144 tests across 37 files** (previous 142/36, plus 2 new tests). The role audit should show role usage but must report **NO-GO**. **Do not rerun a costly full Docker replay expecting it to pass**: the known role gap remains until proper local Supabase infrastructure is available.

PR #11 remains draft and unmerged. No hosted Supabase access, live passenger QR distribution, merchant billing, commission settlement or driver reward activation was performed.

## Owner Mac acceptance — commit 862d5f5

The owner ran `node tests/db/audit-historical-platform-roles.mjs` on branch head `862d5f5`. The offline report detected all three platform-managed roles (`anon`, `authenticated`, `service_role`) referenced by seven of eight historical migrations, including role-specific execution permissions in the August 21 atomic referral RPC. It explicitly reported `verifiedFullStack: false` and `release: NO-GO`.

The owner also ran `npm run build`: **144/144 tests across 37 files passed**, zero lint errors (two existing `<img>` warnings), Next.js 16.5.3 compiled, TypeScript passed and 18 static pages generated. **Accepted:** role inventory and full build at `862d5f5`. **Unverified:** independent full Supabase stack replay, final hosted privilege/RLS checks, real operator login, production release. The `pnpm-lock.yaml` in the local checkout remains untracked and should not be committed to the npm-based repository.

The next milestone must use a disposable unlinked Supabase local stack with separate configuration and verified actual managed roles, not synthetic ROLE grants on vanilla PostgreSQL. Do not run hosted migrations or link production.
