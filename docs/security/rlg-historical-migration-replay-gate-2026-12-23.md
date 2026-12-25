# Rider Local Guide — Historical migration replay evidence gate

**Date:** 2026-12-23. **State:** draft-only verification utility, owner Mac execution pending. **Production status:** NO-GO.

## Accepted engineering baseline

The owner independently ran `npm run build` at `6c731bf` and verified 136/136 tests across 34 files, zero ESLint errors (two existing image warnings), TypeScript and Next.js compile success. The prior disposable synthetic HTTP journey passed. The system remains restricted to local QA with a disabled-by-default read-only hosted-preview Auth probe.

## Why a second replay exists

`tests/http/run-local-postgrest-e2e.sh` intentionally begins with `tests/db/rlg-pr10-local-fixture.sql` and applies only the attribution migrations plus a local publication patch. That proves the synthetic merchant and QR flow, **not** the ability to rebuild historical schema from clean migrations.

`tests/db/run-historical-migration-replay.sh` is a new independent fail-closed test. It:
- rejects remote Docker contexts, inherited hosted database credentials, and repository dotenv files;
- discovers all `supabase/migrations/*.sql` in filename order, enforcing the timestamp naming pattern;
- runs a fresh, unexposed, disposable PostgreSQL 17 container on an isolated Docker network;
- runs every SQL migration against **blank PostgreSQL with no QA fixtures**, stopping at the first error;
- prints the specific failed filename and PostgreSQL error, then removes all disposable infrastructure;
- never executes hosted Supabase SQL, migrations or environment configuration.

A clean bare-PostgreSQL replay is **not sufficient to claim Supabase compatibility**. Supabase-managed roles, extensions, Auth schemas, and platform services must also be accounted for in a separate disposable full-stack Supabase CLI run; blanket creation of fake roles/tables solely to silence migration failures is forbidden.

## First failure triage

When the runner stops, classify the root cause from evidence:
- **Missing historical table or column:** a missing migration, incorrect historical order, or an older schema dependency. Locate the creation in source history and recover a valid provenance chain. Do not add fabricated placeholder entities to production migrations.
- **Missing platform role, extension or Auth schema:** bare PostgreSQL limitation. Preserve the report and validate with an isolated local Supabase stack, not with a hosted project.
- **Existing object or incompatible DDL:** migration idempotency/order issue. Confirm whether the SQL was intended for a pre-existing historical database before proposing changes.
- **Unsafe grants, views or RLS:** require a separate privilege and security review. A syntactically passing replay does not prove tenant isolation.

## Owner Mac acceptance

Run this first (no live credentials, Docker/Colima active):

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
bash -n tests/db/run-historical-migration-replay.sh
bash tests/db/run-historical-migration-replay.sh
```

The runner may **fail intentionally** at a historical dependency gap. That failure is the useful output and must not be described as a security pass. Record the first blocked migration and its stderr. The disposable Docker resources must be removed even on failure.

Then run `npm run build`; the expected contract count is **139 tests across 35 files** (previous 136 tests plus three source-boundary tests). Do not run `supabase db push` or link this checkout to production.

## Remaining real-pilot release gates

Real Supabase Auth identity, protected membership and RLS verification in an authorized isolated preview; independent reviewer/approver separation; complete full-stack migration replay; development dependency remediation; real phone and removable driver QR safety testing; independent security approval. These remain **NO-GO** for real merchant onboarding, passenger QR deployment, payout and subscriptions.
