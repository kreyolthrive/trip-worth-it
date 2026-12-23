# Rider Local Guide — Historical structural baseline diagnostic

**Date:** December 23, 2026. **Status:** isolated diagnostic implementation pending Mac verification. **Release:** NO-GO.

## Accepted owner baseline

Owner Mac verified **139/139 tests across 35 files**, Next.js/TypeScript build and zero lint errors on `bd98231`. The strict blank PostgreSQL migration replay stopped at the first of eight migrations, `20260820180222_rlg_monetization_foundation.sql`, because `public.rlg_businesses` did not exist. The disposable database and network were removed.

The original August 19 remote schema snapshot, `supabase/schema-snapshots/20260819145556_remote_schema.sql`, precedes the first versioned migration. It contains exactly eight core tables: `rlg_businesses`, `drivers`, `business_intake_leads`, `business_actions`, `business_impressions`, `driver_earnings`, `local_discovery_events`, and `pilot_events`. It also contains PK/FK constraints and indexes **but unsafe broad GRANT ALL and ALTER DEFAULT PRIVILEGES statements**.

## New diagnostic implementation

`tests/db/extract-structural-baseline.mjs` generates a temporary, structure-only SQL file from that historical snapshot. It:
- accepts exactly the eight known table names;
- extracts CREATE TABLE, ALTER TABLE ADD CONSTRAINT, and CREATE INDEX statements;
- rejects unexpected table or constraint inventories;
- does NOT copy snapshot ownership, grants, default privileges, functions, platform extensions, policies or data;
- enables RLS and revokes access from PUBLIC on the eight reconstructed tables;
- writes the generated SQL only to a caller-specified absolute temporary location with exclusive creation and restrictive file mode.

The historical replay runner now recognizes **`RLG_STRUCTURAL_BASELINE_DIAGNOSTIC=1`**. In this mode, the extracted structural SQL is applied to the blank disposable PostgreSQL 17 database *before* the eight migrations run in version order. This mode is strictly for discovering the next missing dependency or compatibility issue.

**Default runner behavior is unchanged**: without the flag, apply only the eight migrations to blank PostgreSQL and fail at the missing `rlg_businesses` table.

## Security and provenance limitations

This reconstructed structure is not a production-ready baseline or a Supabase CLI-generated migration. It was extracted from an archived remote schema snapshot whose provenance still needs independent review. It omits managed Supabase schemas, roles, extensions, authorization configuration, and real tenant policy. Follow-on migrations may alter grants, create security-definer routines, or need additional historical dependencies. A successful SQL replay does not certify privilege isolation, correct Supabase Auth behavior, or commercial release readiness. No production migration was created or changed.

Any future baseline intended for deployment requires separate review, approved Supabase migration generation using the installed CLI, a complete isolated Supabase full-stack replay, inspection of final RLS and privilege state, and independent security signoff. Do not copy the historical broad grants into a new migration.

## Mac acceptance commands

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
node --check tests/db/extract-structural-baseline.mjs
bash -n tests/db/run-historical-migration-replay.sh
RLG_STRUCTURAL_BASELINE_DIAGNOSTIC=1 bash tests/db/run-historical-migration-replay.sh
npm run build
```

Expected automated test count: **142 tests across 36 files**. The diagnostic replay is *allowed to fail* at the next real unmet dependency; capture the **first failing migration and error**. A failure should not be bypassed by synthetic merchant fixtures or excess role privileges.

The normal, blank replay remains blocked on the first migration. The diagnostic mode is not authorization for real operators or business onboarding, passenger QR deployments, billing, or driver rewards. Draft PR #11 stays unmerged.
