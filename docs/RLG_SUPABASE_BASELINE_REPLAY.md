# Rider Local Guide: archived baseline replay in single-use Supabase PostgreSQL (December 19, 2026)

**Goal:** test whether the actual archived August 19 baseline and all eight tracked SQL migrations can coexist in a clean **Supabase-distributed PostgreSQL 17** instance. This is a separate diagnostic from the already-PASS minimal-fixture PostgREST+Next.js QR HTTP integration.

## Safeguards

The script `tests/db/run-supabase-baseline-replay.sh` uses the pinned image `public.ecr.aws/supabase/postgres:17.11.0.006` (observed in the user's local Supabase auth stack). It creates a **freshly named disposable** Docker container with `--network none`, no published ports and **no mounted volumes**, and uses `docker exec` to run SQL inside it. It does not access, reset, stop, or alter any existing `supabase_*_auth-stack` containers or databases, the Supabase cloud, or production.

It first checks Supabase-specific schemas/roles, then runs the **unmodified checked-in** `supabase/schema-snapshots/20260819145556_remote_schema.sql` followed by every timestamp-sorted SQL file in `supabase/migrations` under `psql -v ON_ERROR_STOP=1`. This deliberately does not substitute fabricated base tables or automatically relax SQL grants to silence failures.

**Important:** The historical snapshot includes broad `anon` / `authenticated` grants. Those grants are **executed only inside the isolated disposable container** for forensic fidelity and are not endorsed for future production deployment. After a successful replay, the script prints table RLS configuration, role privileges and admin RPC permissions for review. It does **not** certify RLS, customer isolation, auth protection, or production readiness.

## Run (from the existing QA worktree)

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD

bash tests/db/run-supabase-baseline-replay.sh
echo "Supabase baseline replay exit: $?"
docker ps -a --filter "name=rlg-baseline-"
```

The command may need to download the pinned Supabase PostgreSQL Docker image if not cached. Do not run `supabase db reset`, `supabase db push` or `supabase migration repair` on any existing local or hosted project. The runner doesn't require `npm ci` or `npm run build`.

## Interpretation

- **Bootstrap failure:** Supabase-distributed PostgreSQL image alone lacks platform schemas, roles, publications or services. This is an environment prerequisite, **not evidence that all migrations are invalid**.
- **Archived snapshot failure:** report the first SQL error and investigate the exact platform dependency; do not edit the archived source just to pass.
- **Failure at migration N:** captures the first failing file. Some failure modes may require full Supabase platform bootstrap, but genuine migration ordering bugs remain possible.
- **8/8 applied:** confirms *database SQL compatibility for this specific container setup only*. Separately validate RLS and grants under `anon`, `authenticated`, and `service_role`, real PostgREST and Auth API behavior, operator authentication and HTTPS/SSO, plus current GitHub CI status.

**Status:** test runner has been committed to draft PR #10, but this Supabase-compatible archived-baseline replay has **not yet been executed** on the user's Mac. Local QR HTTP E2E remains PASS, historical migration acceptance remains OPEN.


## December 19 — startup failure; diagnostics preserved on next run

User Mac at commit `5427095` invoked the single-use Supabase PostgreSQL image `public.ecr.aws/supabase/postgres:17.11.0.006` with network disabled and no volumes/ports. The container **exited before readiness**. The runner's prior `docker run --rm` removed it before `docker logs` could inspect the failure (`can not get logs from container which is dead or marked for removal`). The script returned exit **1** and `docker ps -a --filter name=rlg-baseline-` confirmed no disposable container remained. **No archived baseline or migration SQL was attempted.**

Patch `d3adf03` removes `--rm` for this single-use test container, keeps the existing trap-based `docker rm -f` cleanup, and on startup failure prints: Docker state/exit/error, image entrypoint and command (without env values), and the last 60 lines of container startup logs. It explicitly records that no SQL ran. The improved harness is **not yet rerun on the user's Mac**. Do not alter the existing local `supabase_*_auth-stack`, switch to the production project, or infer migration incompatibility from this container startup issue.

After updating the isolated QA worktree, run:

```bash
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash tests/db/run-supabase-baseline-replay.sh
echo "Supabase baseline replay exit: $?"
docker ps -a --filter "name=rlg-baseline-"
```

If startup still fails, use the new bounded Docker logs to decide whether full Supabase bootstrap needs a dedicated isolated CLI project rather than a standalone image; do not relax network/isolation boundaries merely to get a green result.


## December 19 — confirmed Docker bootstrap account mismatch

Mac run at `7550f73` started the official Supabase Postgres `17.11.0.006` image and captured a container exit **2**. Logs show initdb succeeded, the internal temporary PostgreSQL server reached readiness, and the official `/docker-entrypoint-initdb.d/migrate.sh` then failed: `FATAL: role "supabase_admin" does not exist`. **No archived snapshot or RLG migrations executed**. The disposable container was removed.

Previous runner incorrectly set `POSTGRES_USER=postgres` on an image whose bootstrap scripts assume the `supabase_admin` database role. Patch `e8523c4` uses `POSTGRES_USER=supabase_admin` for the *isolated throwaway image only*, maintaining the same ephemeral password, `--network none`, no ports, no mounts and cleanup trap. The official migration sequence may create the `postgres` login/roles needed by the subsequent `psql -U postgres` commands; the test must verify this rather than assume success.

**Not yet rerun on Mac**. The next run will show whether the image can finish bootstrapping, whether it has the required Supabase roles and extensions, and whether the archived snapshot then replays. Do not modify existing Supabase containers to supply missing roles.

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash tests/db/run-supabase-baseline-replay.sh
echo "Supabase baseline replay exit: $?"
docker ps -a --filter "name=rlg-baseline-"
```
