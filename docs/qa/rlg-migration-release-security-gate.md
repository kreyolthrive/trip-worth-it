# Rider Local Guide — database migration and independent release security gate

**Status:** draft-only, no production or hosted operations authorized. QA evidence through 2026-12-21 is preserved in `docs/qa/rlg-qr-http-baseline-2026-12-21.md`.

## Gate A: inventory all historical migrations

On the dedicated Mac QA checkout:

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD
python3 tests/db/audit-migration-integrity.py
```

Inventory is **read-only** and prints every tracked migration's SHA-256 and flags for human review. PASS means only naming, ordering and file tracking meet the preflight checks; it **does not** mean SQL replay passed.

## Gate B: isolated database privilege and trigger inspection

The following command reads only the **explicitly named** Rider Local Guide local QA database; it must not be redirected to a remote or shared instance.

```bash
docker exec -i supabase_db_rlg-pr10-isolated-qa-20261219 \
  psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 \
  < tests/db/rlg-release-security-inspection.sql
```

Before running it, confirm the container is still on `rlg-pr10-loopback` and bound to `127.0.0.1:55422`. Inspect results for unprotected public tables, surprising `anon`/`authenticated` grants, definer views, callable security-definer functions, and a trigger wired to the **actual** latest-review merchant gate. Findings require separate reviewed patches; this script changes nothing.

## Gate C: full-history replay (NOT YET PERFORMED)

Use a brand-new disposable **Supabase local stack**, with a unique workdir/project ID, and the real historical migrations — not `tests/db/rlg-pr10-local-fixture.sql`. Confirm CLI support with `supabase --version`, `supabase db --help` and `supabase migration --help` before selecting a replay command. Check image availability, extensions, prerequisite roles and secrets. Never run `supabase db reset` against the existing `rlg-pr10-isolated-qa-20261219` workdir or any linked/remote project.

The next release patch must be a **forward migration** created using `supabase migration new`, with its generated filename committed after validation. The current `docs/qa/rlg-publication-latest-review-local-patch.sql` is test-only; old applied migration files must remain unchanged. Once a full-history replay succeeds, replay the forward migration and verify: latest-approval / revoked / reapproved, trigger rejection, RLS, role grants and idempotence.

## Required release sign-off

- All tracked migration names/hashes reviewed, no duplicate timestamps or drift.
- Full-history replay succeeds from a clean isolated database and persists no test data.
- Forward migration applies once cleanly; fresh database and already-migrated database behavior agree.
- All public schema tables have deliberate grants and enabled RLS where appropriate; all privileged functions, views and triggers reviewed.
- Service-role keys remain server-only; QA and production references cannot be confused.
- Complete auth, hosted RLS, SSO/HTTPS and real-mobile tests are independently documented before production.
- GitHub Actions billing restriction resolved and CI green; independent security reviewer explicitly approves.

**Current decision:** NO-GO. The previously passed synthetic QR and passenger HTTP journeys remain valid, scoped baselines, not full release approval.

## December 22 local environment preflight (user-provided evidence)

- Supabase CLI: **2.122.0**, newer v3.7.0 advertised; no upgrade necessary merely for this read-only preflight.
- `supabase status` in the source worktree reported **Not linked**, deprecated `[inbucket]` config, and missing container `supabase_db_trip-worth-it`. This is the **default stack**, not the separately running QA instance.
- `supabase_db_rlg-pr10-isolated-qa-20261219`: healthy on **127.0.0.1:55422 -> 5432**; separate BizSproutAI `auth-stack` containers remain running; git status clean.
- Repository `supabase/config.toml` uses `project_id = "trip-worth-it"`, `[db].port = 54322`, `[db.seed].sql_paths = ["./seed.sql"]`, and `[inbucket]`; these could collide with or conflict with current stacks if used without isolation.
- First checked historical migration references base tables `public.drivers`, `public.rlg_businesses`, and `public.business_actions`. Presence of all prerequisites in the repository migration chain remains to be established.
- `supabase/seed.sql` was not found in the reviewed branch path. Do not attempt a default reset until the missing seed dependency is safely handled in a disposable project.

A read-only script `tests/db/rlg-full-history-replay-preflight.sh` inventories local Docker availability, migration names/checksums, referenced base-table creation candidates, and seed presence. This is **not** a schema replay and should not be marked as one.

**No changes** to the active QA or BizSproutAI containers, hosted Supabase, data, payments or Vercel. Remain **NO-GO**.

## December 22 full replay preflight: FAIL-CLOSED required

User Mac ran `bash tests/db/rlg-full-history-replay-preflight.sh` at `a26a889`; process returned **0**, but reported **missing prerequisites**:
- `public.drivers`, `public.rlg_businesses`, `public.business_actions` are not created by any of the eight tracked migrations.
- `supabase/seed.sql` referenced by `supabase/config.toml` is absent.
- Supabase CLI v2.122.0, Docker local healthy and worktree clean.

**Correction:** exit code 0 was a **preflight implementation bug**, not evidence that the migrations are replayable. The script now exits **3** when any prerequisite is missing. The baseline definitions were located in `supabase/schema-snapshots/20260819145556_remote_schema.sql` (historical remote snapshot). It contains all three foundational tables, but is **not part of the migration chain** and includes historical extension/schema dependencies. Treat it as an unvalidated *baseline candidate*, not an approved migration.

**Next decision gate:** independently validate the snapshot's provenance, completeness, constraints, RLS, and extension dependencies against a clean disposable Supabase local environment; restore a properly versioned baseline before the first eight migrations in a controlled forward-only replay strategy. Keep old migrations immutable. Do not run `supabase db reset` in the existing worktree; project_id and ports conflict with other active local stacks. The snapshot's presence does not remove the replay blocker.

**Release NO-GO.**

## December 22 corrected preflight verified (Mac)

At `d7b7076`, user reran the read-only preflight. It correctly returned **exit code 3** (blocked), identifying 3 absent base-table migrations, absent `supabase/seed.sql`, and an available historical remote schema snapshot containing the 3 table definitions. This is an **accepted fail-closed result**, not a successful replay.

Repository review of `supabase/schema-snapshots/20260819145556_remote_schema.sql` found eight public base tables, RLS enabled on all eight, and extensions `pg_stat_statements`, `pgcrypto`, `supabase_vault`, `uuid-ossp`. It also contains `GRANT ALL` to browser roles on all eight public tables and postgres default grants for new tables, functions and sequences. The snapshot must **not** be adopted or executed as a migration unmodified.

Read-only snapshot inventory script: `python3 tests/db/audit-remote-schema-baseline.py`. Next replay gate: acquire/validate a safe pre-August historical baseline and a fully isolated Postgres/Supabase fixture (never existing service stacks), preserve chronological application order, test functionality, then draft a reviewed forward migration. No previous migration was changed.

## December 22 historical snapshot inventory — PASS (structural only)

At `d9c8313`, user Mac ran `python3 tests/db/audit-remote-schema-baseline.py` with exit code **0**. SHA-256 `bae1f662086f782e947760f8315d4c338ed03ab95c33599724ef84cee0bde48a`. All eight foundational tables found. Extension dependencies: `pg_stat_statements`, `pgcrypto`, `supabase_vault`, `uuid-ossp`. **16** broad table grants and **6** broad future-object default ACL grants identified. This is structural inventory only, **not** proof of clean database replay or security acceptance.

The candidate snapshot may be used only as historical test input inside a disposable database without host port bindings. It must not be promoted unmodified to the production migration chain; a validated baseline and separate least-privilege remediation remain required.

## December 22 isolated full-history diagnostic replay harness

The accepted snapshot inventory at `d9c8313` confirmed 8 base tables, 4 extension requirements, 16 overly broad browser table grants and 6 unsafe default-grant statements. Commit `08eace8` adds `tests/db/run-disposable-history-replay.sh`, a **diagnostic, not approved migration**, that applies the exact historical remote snapshot then all eight SQL migrations on a throwaway PostgreSQL 17 database with `--network none`, no host port mappings, no volumes and guaranteed cleanup. It deliberately does not modify the snapshot, existing Supabase project config or migrations.

IMPORTANT: bare `postgres:17` may lack `pg_stat_statements`, `supabase_vault`, or other Supabase-managed prerequisites, so failure is an actionable compatibility result, NOT proof that the migration SQL is intrinsically invalid. No real Supabase migration tracking or production-parity Auth is provided by this script. If it fails, capture the first failing SQL statement and resolve the prerequisites in a fully isolated Supabase-compatible image/stack before accepting the replay. Do not bypass or delete security/extension statements just to make it pass.

Full-history replay, independent security review, and the forward hardening migration remain **NOT VERIFIED**. NO-GO remains.

## December 22 first disposable historical replay — startup readiness failure, NOT migration failure

User Mac ran `tests/db/run-disposable-history-replay.sh` at `2361de6`. The script started a network-disabled, no-port disposable PostgreSQL 17 container, but `pg_isready` returned readiness before the configured target database `rlg_history_qa` existed. Bootstrap `psql` failed with `FATAL: database "rlg_history_qa" does not exist`, exit code **2**. The cleanup trap successfully removed disposable container/data.

Commit `dfab44e` fixes this by requiring an actual successful `psql ... -d rlg_history_qa -Atqc 'select current_database()'` query and matching response before running bootstrap. Historical snapshot and eight migrations have **not yet run**, and no schema compatibility conclusion follows from this first attempt. No existing Rider Local Guide or BizSproutAI container was altered.

## December 22 diagnostic replay: missing Supabase Vault in plain PostgreSQL

User Mac at `860cbdd` confirmed the target database readiness correction: `[HISTORY] PASS target database accepts queries`. The harness then began applying the exact remote schema snapshot but failed at `CREATE EXTENSION supabase_vault` because `postgres:17` lacks `supabase_vault.control`. **Exit code 1**; disposable container/data removed. This is a database-image compatibility blocker, not a proven SQL migration failure, and **none of the eight later migrations ran**.

Commit `b636904` allows an explicitly selected **locally cached** image via `RLG_HISTORY_IMAGE`, refusing uncached images and Docker pulls. No running database is reused; no network or host port is exposed. Next run: use read-only `docker image ls` to identify an existing Supabase PostgreSQL 17 image, verify its provenance and correct extension support, then set `RLG_HISTORY_IMAGE` to its exact tag. If no compatible image exists locally, do not bypass/drop the extension and do not consume paid or hosted resources.

**NO-GO** pending real full-history replay and independent security sign-off.

## December 22 cached image verification

User Mac `docker image ls` confirmed `public.ecr.aws/supabase/postgres:17.11.0.006` is already cached (image ID prefix `c141fd17ac6a`). `docker inspect supabase_db_rlg-pr10-isolated-qa-20261219` confirms that the healthy isolated Rider Local Guide QA database runs the **exact same image tag**. `postgres:17` is also cached but failed earlier at missing `supabase_vault`.

Use the updated disposable harness with `RLG_HISTORY_IMAGE=public.ecr.aws/supabase/postgres:17.11.0.006`; it does not publish host ports or reuse/alter the existing QA or BizSproutAI stacks. **Do not claim success until the complete snapshot and all eight migrations execute with exit 0.** Supabase-managed image initialization may reveal further prerequisites requiring safe correction.

Only a local image candidate has been verified; no replay results for this image have yet been supplied.

## December 22 Supabase image process exited before readiness

User Mac ran replay with cached `public.ecr.aws/supabase/postgres:17.11.0.006` at `30ac77b`. The disposable container disappeared before the target DB became queryable, yielding exit code **1**. Original harness used `docker run --rm`, preventing inspection of its failure. Consequently the snapshot and all eight migrations were **not** run with this image.

Commit `a695995` removes `--rm` from disposable `docker run`, inspects early container exit state, and prints the disposable container's terminal Docker logs before its existing EXIT trap forcibly removes that exact container. No host ports, volume reuse or networks are enabled; none of the existing QA or BizSproutAI containers is targeted. Next run should capture the actual Supabase image initialization error. Do not infer the cause until logs are available.

## December 22 Supabase Postgres image bootstrap dependency — confirmed

User Mac ran the image-matched disposable replay at commit `486064e`. The disposable image `public.ecr.aws/supabase/postgres:17.11.0.006` successfully performed `initdb` and created `rlg_history_qa`, but then `/docker-entrypoint-initdb.d/migrate.sh` failed: `supabase_admin@rlg_history_qa FATAL: role "supabase_admin" does not exist`. Container exit **2**, harness exit **1**, and disposable cleanup completed. **No historical Rider Local Guide SQL was executed**.

Do not patch the historical schema, fabricate a privileged role, or use the existing QA database as a substitute. Commit `74f367f` adds `tests/db/inspect-supabase-image-bootstrap.sh`, a read-only inspection of cached image entrypoint/init-script filenames and relevant role creation references. The next engineering decision depends on confirming the actual supported role bootstrap order in that image. The script starts no database, binds no ports, pulls no image, and touches no existing container.

**Release NO-GO.** Complete snapshot-plus-eight-migration replay still not verified.

## December 22 cached image initialization-script inspection — PASS (read-only)

User Mac ran `tests/db/inspect-supabase-image-bootstrap.sh` at commit `6a4d97a`, exit code **0**. Exact cached image `public.ecr.aws/supabase/postgres:17.11.0.006` advertises `docker-entrypoint.sh` and `postgres -D /etc/postgresql`. The image contains `/docker-entrypoint-initdb.d/migrate.sh`, a `migrations/` directory and six `init-scripts/` files including `00000000000000-initial-schema.sql`. The runner uses `supabase_admin` early and later processes init scripts; direct image invocation in the replay harness exited with a missing `supabase_admin` role.

**Next diagnostic:** commit `5b3e603` extends that read-only image inspector to print the relevant runner control flow, initial role-bootstrap schema, and entrypoint dispatch. We have **not established whether** image initialization needs specific CLI-supplied environment variables, an earlier bootstrap, or a different invocation mode. Do not guess/create broad-privilege roles or modify the historical SQL until the exact bootstrap contract is observed.

**No full-history replay performed. Release NO-GO.**
