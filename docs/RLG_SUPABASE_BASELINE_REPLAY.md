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


## December 19 — image initializes but is not a complete Supabase bootstrap

Mac run at commit `0cd00bd` corrected the initial bootstrap user to `supabase_admin`. The standalone Supabase Postgres image **did start successfully** and responded to the readiness query. The preflight returned `extensions-schema:vault-schema:anon:authenticated:service_role=true:false:false:false:false`; i.e., only the `extensions` schema was available, while `vault` and the three application API roles were absent. The script stopped *before* the archived SQL snapshot, returned **exit 1**, and removed its isolated container.

**Interpretation:** This is a **platform bootstrap deficiency** in running the Supabase Postgres image alone; it does *not* mean any of the eight Rider Local Guide migrations failed. Never create ad-hoc empty `vault` schemas or `anon`/`authenticated`/`service_role` roles just to turn the test green: these roles and their grants/ownership form part of the security model.

Supabase CLI changed significantly in November 2026 (v3 changed local defaults), and its current documentation offers **independently named local stacks** and a workflow for running multiple local projects. For fidelity, a new isolated CLI stack (separate name, directory, ports, and volumes) is preferred over adding fake bootstrap SQL to this standalone container. Before designing a safe runner, first discover the **actual CLI version and supported flags** on the user's Mac, without starting, stopping or resetting any stack.

Safe read-only discovery commands:

```bash
cd ~/rlg-pr10-local-qa
supabase --version
supabase --help
supabase start --help
supabase stack --help
docker ps --format '{{.Names}}'
```

If `supabase` is not installed, report that; do not use a guessed CLI version or automatically install/upgrade anything. Do not run `supabase start` from the existing repo root (where a different `auth-stack` is already present) before confirming its project identity, supported `--stack` and `--workdir` isolation flags, and unique ports. Do not run `supabase db reset`, `supabase stop` or `supabase stack destroy` on any existing project.

**Gate result:** source baseline inventory PASS, prior minimal-fixture QR HTTP E2E PASS, **actual Supabase bootstrapped archival replay NOT VERIFIED**, 0/8 RLG SQL migrations attempted in this run.


## December 19 — Supabase CLI v2 isolation discovery and preparation

User Mac reports **Supabase CLI 2.122.0**; CLI v3.7.0 is offered but **not installed or needed**. `supabase start --help` supports `--workdir` and `--exclude`, but CLI v2 **has no `stack` subcommand**. Existing running Docker containers are `supabase_rest_auth-stack`, `supabase_inbucket_auth-stack`, `supabase_auth_auth-stack`, `supabase_kong_auth-stack`, and `supabase_db_auth-stack`. These must not be stopped, reset or reused.

Added `tests/db/prepare-isolated-supabase-cli.sh` (`b74dcaa`) to create **only a new config directory**, `~/rlg-pr10-isolated-qa-20261219`, via `supabase init --workdir ... --yes` and set a distinct project identity plus API/DB/Studio/Inbucket ports `55421/55422/55423/55424`. The runner refuses an already existing destination and CLI versions other than the observed 2.122.0. It **never runs `supabase start`, `supabase stop`, `supabase db reset`, `supabase link`, or cloud commands** and doesn't copy the repo's migrations into the new project, avoiding premature automatic execution.

On the user's Mac, prepare the separate config:

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash tests/db/prepare-isolated-supabase-cli.sh
echo "Isolated config preparation exit: $?"
```

**This is configuration preparation only**, not a successfully started Supabase-compatible environment. Inspect generated config, assess whether all port settings are unique and free, confirm that all original auth-stack containers remain unchanged, and only then consider a scoped `supabase start --workdir ~/rlg-pr10-isolated-qa-20261219` with `--exclude` or other supported v2 flags. Do not automatically apply the historical snapshot or mutations to an existing database. The archived snapshot includes broad `anon` privileges; reviewing RLS and access grants remains mandatory.

The *standalone image* experiment remains blocked on missing vault schema and Supabase roles and was correctly cleaned up. Full historical migration replay is **not yet verified**.


## December 19 — CLI v2 isolated configuration created; port collision found and repair prepared

User Mac executed `tests/db/prepare-isolated-supabase-cli.sh` at commit `18e117b`, creating `~/rlg-pr10-isolated-qa-20261219/supabase/config.toml` with dedicated project ID. Exit **0**; the existing five `supabase_*_auth-stack` containers remained running and unchanged. **No new QA Supabase stack was started.**

The generated config still had active `port = 54324` (inbucket), `54329` (pooler), `54327` (analytics), and potentially a `db.shadow_port`, because the first preparation script only altered top-level API/DB/Studio sections. This is **not safe to start** alongside the existing Mailpit host binding at `127.0.0.1:54324`.

Added `tests/db/repair-isolated-supabase-ports.sh` (`1ddcd99`, refined at `986abc0`) which runs **only against the previously created dedicated QA config**, checks its exact project ID, refuses symlinks or already-created QA database containers, audits every active section-scoped port, checks desired loopback bindings are available, and rewrites only this config to unique ports:

| Setting | Port |
| --- | ---: |
| API | 55421 |
| DB | 55422 |
| DB shadow (when present) | 55420 |
| Studio | 55423 |
| Inbucket / Mailpit | 55424 |
| Pooler | 55429 |
| Analytics | 55427 |

The original creation script was also corrected for future *new* QA projects (`532c902`). It must **not be rerun** for this existing directory, as it correctly refuses to overwrite it.

Run **only the repair/preflight** in `~/rlg-pr10-local-qa` after fetching latest branch:

```bash
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash tests/db/repair-isolated-supabase-ports.sh
echo "Isolated port preflight exit: $?"
docker ps --format '{{.Names}}'
```

This script **does not start, stop or reset any Supabase stack, apply snapshots/migrations, change hosted resources, or upgrade CLI**. After the port preflight passes, inspect the complete dedicated config and services before deciding how to start the independent stack. All-eight migration replay remains OPEN; never run the historical snapshot against the existing `auth-stack`.


## December 19 — Mailpit configuration section mismatch fixed

User Mac fetched `f67b879` and ran the dedicated QA port-repair script. It safely exited **1 with no edits** because its strict parser expected `[inbucket].port` while the Supabase CLI **2.122.0**-generated configuration actually contains `[local_smtp].port`:

```text
[PORTS] Unexpected/missing config ports; no edits. extra=[('local_smtp', 'port')] missing=[('inbucket', 'port')]
```

All five original `auth-stack` containers remained up; no isolated QA stack started or migrations were applied.

Fix `e9dfd71` recognizes the observed CLI v2.122.0 `[local_smtp]` port and, for older templates only, the alternative `[inbucket]` name. It explicitly rejects configurations containing **both** sections and still rejects all other unexpected/missing port keys before writing. Fix `874a9a4` aligns the first-run **creation** script with `[local_smtp]`; do not rerun creation on the already existing QA project.

On Mac, fetch latest branch and rerun **only** `tests/db/repair-isolated-supabase-ports.sh`. Do not start Supabase until its result is 0 and all expected port values are confirmed. This patch is **not yet executed** by the user.


## December 19 — isolated QA port audit PASS; guarded startup prepared

User Mac at commit `cfddb2c` executed `tests/db/repair-isolated-supabase-ports.sh` with **exit 0**. It confirmed the correct project ID `rlg-pr10-isolated-qa-20261219`, and validated/updated the following active section-scoped port keys:

- `api.port=55421`
- `db.port=55422`
- `db.shadow_port=55420`
- `db.pooler.port=55429`
- `studio.port=55423`
- `local_smtp.port=55424`
- `analytics.port=55427`

The validator confirmed the desired loopback bindings were available; it only modified the dedicated QA config. All five existing `supabase_*_auth-stack` containers were unchanged. No QA services, snapshot, or migrations were started.

Added `tests/db/start-isolated-supabase-cli.sh` (`bc4c535`, refined at `27e3917`) to start **only the dedicated CLI 2.122.0 QA workdir**, after fail-closed checks for project ID, every expected port, free host bindings, clean new workdir (no migrations or seed), local Docker context, absence of cloud environment variables, and intact existing `auth-stack`. It invokes `supabase start --workdir "$HOME/rlg-pr10-isolated-qa-20261219"` only after those gates and does not execute archived SQL. Supabase CLI startup output may display credentials; **do not share unredacted keys or DB passwords** in chat.

To start the dedicated QA stack from `~/rlg-pr10-local-qa` after fetching the latest PR branch, run:

```bash
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD

bash tests/db/start-isolated-supabase-cli.sh
echo "Isolated QA stack startup exit: $?"
docker ps --format '{{.Names}}'
```

If the CLI start returns nonzero, inspect only the QA-specific containers and sanitized errors; do not stop or reset the existing auth-stack or loosen authentication. **This startup harness is committed but has not yet been run on the user's Mac.** Its success would prove an independent platform bootstrap only; archived baseline replay + eight migrations + privilege/RLS review remain separate release gates.


## December 19 — QA startup stopped at malformed generated Python preflight

The user fetched PR HEAD `f174eb2` and ran `tests/db/start-isolated-supabase-cli.sh`. The embedded Python interpreter stopped at line 4 with `SyntaxError: unterminated string literal`. The script exited **1**, before any `supabase start` command; `docker ps` still showed the original five `auth-stack` containers only.

Inspection of the committed shell file found that its embedded Python here-document was truncated and malformed, including an incomplete regular expression. This is a **test harness defect**, not Supabase startup, SQL migration, or deployment failure.

Fixed in `4645481`: rewrote the entire preflight with a complete single Python heredoc that reads the dedicated QA config, requires the exact project identity and seven port keys/values, checks loopback availability, validates original `auth-stack` container presence, and only then starts the isolated CLI workdir. The fetched GitHub file was checked for one `<<'PY'` opener and one standalone `PY` closing delimiter, plus full checks and start invocation. The updated script **has not been run on the user's Mac**.

For an additional **syntax-only** check before executing the new QA startup, run:

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD

bash -n tests/db/start-isolated-supabase-cli.sh
echo "Shell syntax exit: $?"

bash tests/db/start-isolated-supabase-cli.sh
echo "QA startup exit: $?"
docker ps --format '{{.Names}}'
```

Supabase CLI startup may output keys/passwords; **redact before sharing**. This guarded startup still does not apply the archived schema snapshot or any of the eight RLG migrations. The previous local real QR HTTP E2E remains PASS; full migration history and release gates remain OPEN.


## December 19 — independent QA DB exists already; do NOT rerun startup

User Mac at `9421efd` ran `bash -n tests/db/start-isolated-supabase-cli.sh` successfully (exit **0**), then the guarded startup script stopped in Python port preflight: `[QA START] Port unavailable: 55422 [Errno 48] Address already in use` (exit **1**). Docker then showed three QA containers already running: `supabase_db_rlg-pr10-isolated-qa-20261219`, `supabase_studio_rlg-pr10-isolated-qa-20261219`, and `supabase_storage_rlg-pr10-isolated-qa-20261219`, alongside all five existing `auth-stack` containers. **The guarded script did not start these QA containers during this attempt**: they predated its start action (the port preflight failed first), and their origin/initialization state has not been independently confirmed.

The occupied 55422 port is consistent with the already-running QA database, not proof of a conflict with the preexisting `auth-stack`. Do NOT rerun `start-isolated-supabase-cli.sh` or `supabase start`, and do NOT stop or reset any stack without examining state. Added `tests/db/inspect-running-isolated-supabase.sh` (`08e0182`): a **read-only** inventory requiring the exact isolated project ID and database container, checking runtime health/host port bindings and querying role/schema/table presence via `docker exec` on that specific QA DB. It does **not** start, reset, apply SQL, contact cloud, or touch the original `auth-stack`.

After fetching latest draft PR head:

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash tests/db/inspect-running-isolated-supabase.sh
echo "Isolated QA inspection exit: $?"
docker ps --format '{{.Names}}'
```

If the read-only query fails or tables already exist, **do not** replay the archived snapshot yet. The existing QA database needs state and provenance review first. The local minimal-fixture HTTP journey remains PASS; the complete baseline + eight migrations still NOT VERIFIED.


## December 19 — QA containers no longer present in docker ps

User Mac at \`47761c0\` executed read-only \`tests/db/inspect-running-isolated-supabase.sh\` and received \`[QA INSPECT] Isolated QA database is not running\`, exit **1**. A subsequent \`docker ps --format '{{.Names}}'\` showed only the five established \`auth-stack\` containers. This contrasts with the immediately preceding output in which QA \`db\`, \`studio\` and \`storage\` containers were running. Their creation/shutdown mechanism has **not** been established; do not assume their absence proves the QA DB was safely cleaned or that migrations were absent.

Added \`tests/db/inspect-isolated-qa-lifecycle.sh\` (\`76ef6d4\`), a **read-only forensic inspector** for the exact dedicated project. It inventories running and stopped QA containers via \`docker ps -a\`, reports bounded state/exit/health/start/finish metadata without printing environment secrets, confirms the separate \`auth-stack\` remains running, and lists local Supabase workdir directories. It does **not** start/stop/reset anything or execute schema SQL. The script itself has not been run on the user's Mac.

After fetching the latest PR branch, run:

\`\`\`bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash tests/db/inspect-isolated-qa-lifecycle.sh
echo "QA lifecycle inspection exit: $?"
\`\`\`

Do not call \`supabase start\`, \`supabase stop\`, \`db reset\`, or repeat migration replay until the separate QA environment's lifecycle and data state are confirmed. Full archive + 8/8 migration replay remains **NOT VERIFIED**; prior local QR HTTP integration remains **PASS**.


## December 19 — QA Docker containers absent, persistence state still unknown

User Mac fetched \`2e9ea24\` and ran \`tests/db/inspect-isolated-qa-lifecycle.sh\` successfully, **exit 0**. Docker \`ps -a\` showed **no retained QA containers**, while the original five \`auth-stack\` containers were still running with healthy Auth, Mailpit, Kong and PostgreSQL. The separate QA directory still contains \`supabase/.branches\`, \`supabase/.temp\`, \`supabase/.temp/start-secrets\`, and \`supabase/snippets\`. No database query, archived schema replay, or migrations were performed.

The QA containers' absence by itself does **not** establish that the separate database's Docker volume was deleted or that its SQL state is empty. Added \`tests/db/inspect-isolated-qa-persistence.sh\` (\`3f34a3c\`), a **read-only** inventory of QA-named Docker containers, volumes, networks, and workdir directories; it does not show secrets, delete volumes, start containers, or access production. The persistence check is **not yet run** on the user's Mac.

From \`~/rlg-pr10-local-qa\` after fetching latest PR branch:

\`\`\`bash
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash tests/db/inspect-isolated-qa-persistence.sh
echo "QA persistence inspection exit: $?"
\`\`\`

If QA volumes remain, inspect ownership and schema provenance before any startup/replay; **do not delete or reset any volume**, including ones that appear to belong to the QA project, until its data state is established. Existing local QR HTTP integration PASS is unaffected; full Supabase-compatible baseline plus 8 migrations remains NOT VERIFIED.


## December 19 — read-only QA persistence check passed; guarded clean startup follows

User Mac fetched \`4f0a7ef\` and ran \`tests/db/inspect-isolated-qa-persistence.sh\` with **exit code 0**. It found **no QA-named containers (running or stopped), Docker volumes or networks**. All five existing \`auth-stack\` containers remained running. Only the dedicated QA directory and \`supabase/.temp/start-secrets\` folder were listed. This is strong evidence that no QA-named infrastructure is retained, but it does not independently prove there are no anonymous Docker volumes or that any previous database state was fully removed.

Updated \`tests/db/start-isolated-supabase-cli.sh\` (\`8f12222\`) to explicitly refuse **any residual QA-named container, volume, or network** before its guarded local startup attempt. It still checks exact project ID, seven dedicated ports, clean QA migrations/seed path, CLI v2.122.0, local Docker Unix endpoint, and the unchanged five \`auth-stack\` containers. Startup does not import the archived baseline or run any Rider Local Guide migrations.

Next, from the QA worktree, fetch the current draft PR head, check shell syntax, and attempt *only* the isolated startup:

\`\`\`bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash -n tests/db/start-isolated-supabase-cli.sh
echo "Shell syntax exit: $?"
bash tests/db/start-isolated-supabase-cli.sh
echo "Isolated QA start exit: $?"
docker ps --format '{{.Names}}'
\`\`\`

**Do not paste unredacted Supabase CLI output**, because startup can display API service-role keys and database credentials. If startup is unsuccessful, do not immediately retry: inspect QA-only container lifecycle first. No hosted, production or original local auth-stack changes are authorized. Full eight-migration replay remains NOT VERIFIED.


## December 19 — independent QA startup failed to publish Analytics on 0.0.0.0:55427

User Mac on \`5f749f9\` passed shell syntax, the dedicated seven-port loopback checks, QA residual-resource guard, and unchanged \`auth-stack\` container preflight. CLI v2.122.0 successfully entered database initialization, ran \`roles.sql\` and began starting the separate QA services, but Docker refused the **Analytics wildcard host bind** \`0.0.0.0:55427/tcp\`: \`address already in use\`. CLI shut the newly launched QA services down; its exit was **1**. A follow-up \`docker ps\` showed only the original five \`auth-stack\` containers. \`no files matched pattern: supabase/seed.sql\` also appeared; it is not presently identified as the fatal cause. **No archived baseline or eight RLG migration SQL files were applied.**

Root cause of the preflight miss: testing \`127.0.0.1:55427\` availability does not prove Docker can bind \`0.0.0.0:55427\`, since a wildcard listener or another interface can conflict. A concurrent branch update to \`tests/db/start-isolated-supabase-cli.sh\` at \`936eead\` has already changed the guarded Python test to a **wildcard IPv4 bind** for each port; this is stronger but has **not been rerun** on the user's Mac. The actual owner of port 55427 is still UNKNOWN.

Added read-only \`tests/db/inspect-qa-analytics-port.sh\` (\`aae140d\`) to show macOS \`lsof\` listener on 55427, Docker published-port names, remaining QA containers and named resources, and original auth-stack names. It does not kill or change anything. **Run this diagnostic before altering a port or restarting the stack.**

\`\`\`bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash tests/db/inspect-qa-analytics-port.sh
echo "Analytics port inspection exit: $?"
\`\`\`

If a legitimate host process owns 55427, the preferred resolution is moving **only the isolated QA analytics port** to an independently verified free port in its dedicated config (plus updating expected-port guards); never kill the host process or alter existing \`auth-stack\`. If the listener is stale/transient, re-run the wildcard preflight only after confirming state. A clean startup still needs independent bootstrap/role/schema checks and then the separately reviewed archive + 8 migration replay.


## December 19 — port 55427 read-only owner inspection found no active listener

User Mac at commit \`7052d88\` ran \`tests/db/inspect-qa-analytics-port.sh\` with exit **0**. \`lsof -nP -iTCP:55427 -sTCP:LISTEN\` produced no listeners; no running Docker container published 55427. QA containers (including stopped), QA-named volumes, and QA-named networks were all absent. The same five original \`auth-stack\` containers were still running.

The earlier \`0.0.0.0:55427\` Docker bind failure may have been transient (for example during startup/teardown), but the owner at failure time is **not known**, and the check does not prove the port can never conflict. The current guarded startup script on this branch already preflights **wildcard 0.0.0.0 binds** on all seven dedicated ports (commit \`936eead\`), unlike the previous localhost-only version.

A single controlled retry is reasonable; if the bind fails again, **stop retrying**, collect the read-only port report and QA lifecycle data, then consider moving only QA Analytics to a newly verified free port. Do not stop unrelated Mac processes, alter existing auth-stack, or reset any database. From the dedicated QA worktree after fetching latest branch:

\`\`\`bash
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash -n tests/db/start-isolated-supabase-cli.sh
bash tests/db/start-isolated-supabase-cli.sh
echo "QA startup exit: $?"
docker ps --format '{{.Names}}'
\`\`\`

**Redact any generated service-role keys or database passwords printed by Supabase startup.** Archived schema and eight migrations are still NOT VERIFIED. The startup script is already updated for wildcard checks, but this retry has **not** been run on the user's Mac.


## December 19 — repeated Analytics wildcard port conflict; exclude nonessential Logflare and Vector

User Mac ran guarded QA startup again at \`bfe2dc1\`; preflight verified all seven wildcard IPv4 ports, no residual QA Docker resources and intact five \`auth-stack\` containers. The CLI initialized the QA database and globals via \`roles.sql\`, then **again** failed to start the Analytics container because Docker could not bind \`0.0.0.0:55427\` (\`address already in use\`). CLI stopped its newly started QA services; exit **1**; subsequent \`docker ps\` reported only the original five \`auth-stack\` containers. Because this same failure repeated after a wildcard bind preflight, do **not** retry an identical full-service startup. The actual bind owner during the CLI service-start sequence is unknown.

For the **limited database archive/migration verification goal**, CLI v2.122.0 \`supabase start --help\` lists \`--exclude\` with \`logflare\` and \`vector\` as valid service names. Added a guarded startup variant at \`tests/db/start-isolated-supabase-cli.sh\` (\`5db26b8\`) that calls \`supabase start --workdir "$DIR" --output-format text --exclude logflare,vector\` only after its existing project/port/context/resource guards. This deliberately omits the Analytics/Logflare and log-forwarding services that are **not required** for examining base schema, SQL migrations, roles and RLS. It is **not a complete all-services Supabase stack smoke test**. No script edits to the archived baseline, hosted DB or \`auth-stack\` were made. The change is **not yet executed** on the user's Mac.

A single controlled attempt with this materially different service set is appropriate, after inspecting for residual QA containers/named volumes/networks:

\`\`\`bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash -n tests/db/start-isolated-supabase-cli.sh
bash tests/db/start-isolated-supabase-cli.sh
echo "Isolated QA startup exit: $?"
docker ps --format '{{.Names}}'
\`\`\`

**Do not paste credentials from CLI startup.** If the newly scoped stack still fails, do not retry indefinitely or weaken security; inspect the next concrete failure. Full archived schema plus eight migration replay, RLS/Auth and GitHub CI remain unverified.


## December 19 — manual CLI invocation targeted WRONG project (shell-local DIR unset)

User ran **directly in their Mac terminal**, rather than via the guarded startup wrapper:

\`\`\`bash
supabase start --workdir "$DIR" --output-format text --exclude logflare,vector
\`\`\`

No shell assignment to \`DIR\` had been made in that terminal. The variable was internal to a prior Bash script; script-scoped variables do **not** persist in the interactive shell. Supabase therefore discovered the **current repo** config instead of the dedicated QA workdir. Evidence: CLI attempted container \`supabase_db_trip-worth-it\`, not \`supabase_db_rlg-pr10-isolated-qa-20261219\`, and tried host port **127.0.0.1:54322**. Docker refused this because the original \`auth-stack\` database already uses that port. CLI reported a failed start and stopped the containers it had started; the state of any residual \`trip-worth-it\` resources is not yet independently verified.

**Do not call \`supabase stop\`, \`db reset\`, or direct CLI start from the original repo.** First use read-only \`docker ps -a --format '{{.Names}}'\` and specifically check any \`supabase_*_trip-worth-it\` remnants before cleanup. The correct, explicit QA path is \`$HOME/rlg-pr10-isolated-qa-20261219\`; use the guarded \`tests/db/start-isolated-supabase-cli.sh\` rather than copying shell commands containing unresolved \`$DIR\`.

This is an operator invocation/workdir error, not evidence of a broken migration nor a new Analytics failure. The archived snapshot and eight migrations remain NOT VERIFIED; PR stays DRAFT/NO-GO.


## December 19 — reduced logging startup reached health checks; Node container images failed

User's attached Mac CLI transcript from commit \`2a6162f\` shows the **correct isolated QA project** passed identity/port/no-residual/auth-stack checks and began Supabase CLI startup with \`--exclude logflare,vector\`. The CLI initialized the DB, seeded globals from \`roles.sql\`, started services and waited for health checks. Several services then failed health:

- \`supabase_pg_meta_rlg-pr10-isolated-qa-20261219\`: Node v22.23.3 repeatedly reported \`ERR_INVALID_PACKAGE_CONFIG\` while reading \`/usr/src/app/node_modules/close-with-grace/package.json\`.
- \`supabase_studio_rlg-pr10-isolated-qa-20261219\`: Node v22.23.3 repeatedly reported \`ERR_INVALID_PACKAGE_CONFIG\` for \`/app/apps/studio/package.json\`.
- \`supabase_realtime_rlg-pr10-isolated-qa-20261219\`: CLI classified as unhealthy; user transcript does **not** establish the underlying Realtime cause.

CLI stopped QA containers and returned exit **1**. Subsequent \`docker ps\` showed the five existing \`auth-stack\` containers, unchanged. **No RLG archived baseline or eight migration SQL files were run.** The preceding “no files matched pattern: supabase/seed.sql” message was not established as the fatal error.

For the specific purpose of **database bootstrap, archived SQL replay, role and RLS inventory**, changed the guarded QA startup script at \`97872c4\` to use the documented CLI v2.122.0 \`--exclude\` list for every optional service, retaining only PostgreSQL:

\`\`\`bash
supabase start --workdir "$DIR" --output-format text \
  --exclude gotrue,realtime,storage-api,imgproxy,kong,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
\`\`\`

The script still refuses wrong project ID, cloud context, bound wildcard ports, residual QA-named containers/volumes/networks, and missing original \`auth-stack\` containers. This materially changes the test to a **database-only** QA bootstrap; it does NOT prove Auth, REST, Storage, Realtime, Studio, or any hosted behavior. Do not delete/pull replacement images merely to mask repeated \`ERR_INVALID_PACKAGE_CONFIG\` failures. This patch has **not** been executed on the user's Mac; confirm no residual QA resources before a controlled run.

Next Mac commands (redact any displayed credentials):

\`\`\`bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash -n tests/db/start-isolated-supabase-cli.sh
bash tests/db/start-isolated-supabase-cli.sh
echo "QA database-only start exit: $?"
docker ps --format '{{.Names}}'
\`\`\`

If startup succeeds, **first run the read-only** \`tests/db/inspect-running-isolated-supabase.sh\` to check platform role/schema presence and whether Rider Local Guide public tables already exist. Do not restore the archived historical snapshot until that state has been reviewed. Full 8/8 SQL migration replay and independent security/CI approval remain NOT VERIFIED.


## December 19 — isolated Supabase database-only CLI bootstrap PASSED

User Mac at PR SHA \`59f290f\` ran guarded \`tests/db/start-isolated-supabase-cli.sh\`, which passed seven wildcard IPv4 host-port checks, refused residual QA-named Docker resources, and confirmed the original five \`auth-stack\` containers intact. Supabase CLI v2.122.0 initialized the **dedicated** \`rlg-pr10-isolated-qa-20261219\` PostgreSQL database, initialized schema, seeded \`roles.sql\`, and reported \`Started supabase local development setup.\` The wrapper's exit code was **0**. Docker listed \`supabase_db_rlg-pr10-isolated-qa-20261219\` plus the original five \`auth-stack\` containers; no Studio, Analytics, Realtime, Auth or REST QA services were started. The warning \`no files matched pattern: supabase/seed.sql\` was nonfatal.

**Security:** CLI output explicitly warned that local services bind \`0.0.0.0\`, may be network accessible, and use shared/default development credentials. No sensitive key is quoted here. Because the QA database has dev credentials, do not port-forward or expose it, and keep testing on a trusted/private local network with OS firewall protections. The database-only bootstrap is **not proof of localhost-only binding**, nor a production-ready setup.

**Acceptance:** isolated database-only bootstrap PASS. The archived \`20260819145556_remote_schema.sql\` and eight tracked Rider Local Guide migrations have **not yet been applied**, and the pre-existing QA schema should be inspected before any SQL restore.

Next action (safe read-only check):

\`\`\`bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash tests/db/inspect-running-isolated-supabase.sh
echo "QA database inspection exit: $?"
\`\`\`

The inspector prints only Docker container status/host-port mapping, role and schema presence, and existing RLG public table existence; it does not apply migrations. After inspection, review whether the archived snapshot is compatible with the initialized Supabase platform schemas and examine historical \`anon\` grants before replay. Original \`auth-stack\` remains untouched; PR stays draft, historical 8/8 RLS/CI production approval NOT VERIFIED.


## December 19 — running isolated QA database: read-only bootstrap inspection PASS

User Mac at PR SHA \`1d34862\` ran \`tests/db/inspect-running-isolated-supabase.sh\` against the explicit container \`supabase_db_rlg-pr10-isolated-qa-20261219\`; the script exited **0**. PostgreSQL container is running **healthy**. All four Supabase roles \`anon\`, \`authenticated\`, \`service_role\` and \`supabase_admin\` exist. All four platform schemas \`auth\`, \`storage\`, \`extensions\` and \`vault\` exist. The Rider Local Guide tables \`public.drivers\`, \`public.rlg_businesses\`, \`public.business_actions\` and \`public.rlg_vehicle_placements\` were **absent**. The five preexisting \`auth-stack\` containers remained running separately.

**Important security finding:** Docker's QA database port mapping shows both \`0.0.0.0:55422\` and \`[::]:55422\` with CLI default development credentials. This is **not localhost-only** and must be restricted by network/firewall policy before replaying archived SQL containing broad historical public grants. Do not expose or port forward the QA port, do not reuse credentials outside this disposable environment, and do not assume prior port-binding preflight protects against external connections.

**Gate outcomes:** local minimal-fixture QR HTTP E2E PASS, isolated database-only bootstrap and read-only role/schema/table inspection PASS. **Full archived schema plus eight historical migrations NOT YET REPLAYED.** A compatible baseline is plausible but must be separately reviewed, especially its public grants and platform-schema DDL. No QA baseline restore, existing \`auth-stack\` changes, cloud Supabase changes or production deployment has occurred.

Next preparation should add a strict exact-QA-container replay gate and verify that only the intended, trusted local environment can reach the QA DB. Report the first archived snapshot error separately from migration errors; don't issue \`db reset\`, \`db push\` or replay onto the existing \`auth-stack\`.


## December 20 — guarded historic replay prepared, READ-ONLY mode is the only currently safe action

User authorized preparing a replay of the archived \`20260819145556_remote_schema.sql\` followed by the eight tracked SQL migrations, **targeting only** \`supabase_db_rlg-pr10-isolated-qa-20261219\`.

Added \`tests/db/run-guarded-qa-history-replay.sh\` (initial \`7d3507a\`, guard refined \`80c5760\`). It uses an exact QA project ID/config, explicit running QA container, local Unix Docker context, intact original \`auth-stack\`, checks the expected port and its host binding, confirms the four Supabase roles and schemas, rejects a nonempty public schema or already-recorded migration history, and inventories exactly eight chronological SQL files. **Default \`--check\` does not execute any archive or migration SQL.**

The \`--apply\` path is separately gated behind (1) confirmed loopback-only QA DB host binding, and (2) explicit \`RLG_QA_REPLAY_CONFIRM=ONLY_rlg-pr10-isolated-qa-20261219\`. It stops at the first SQL failure, and **a partially applied QA database must never be blindly rerun**. Applying the old snapshot reproduces historical broad anonymous grants; this is only acceptable on an appropriately isolated disposable QA database for forensic comparison and does not imply the grants are approved or safe to carry forward.

At last observed Docker inspection, the QA DB was exposed on \`0.0.0.0:55422\` and \`[::]:55422\`, so the replay runner's \`--apply\` branch is **intentionally BLOCKED**. Do not set the confirmation variable or run \`--apply\` until the QA bind has been secured and separately checked. The guard checks actual Docker port bindings, rather than assuming Supabase CLI's local service address is loopback-only.

From the dedicated clean QA worktree after fetching latest PR head, run **only the preflight**:

\`\`\`bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash -n tests/db/run-guarded-qa-history-replay.sh
bash tests/db/run-guarded-qa-history-replay.sh --check
echo "Historical replay preflight exit: $?"
\`\`\`

The script itself has **not yet been executed on the user's Mac**. Historical archived baseline + 8/8 SQL, RLS privilege checks, CI and independent security release approval remain OPEN. Keep PR #10 draft/unmerged; do not touch production, existing auth-stack, payouts or passenger pilot.


## December 20 — guarded replay preflight found optional CLI migration-history table absent

User Mac at SHA \`23838ed\` ran \`bash -n tests/db/run-guarded-qa-history-replay.sh\` successfully. The read-only \`--check\` verified the exact QA database and original auth-stack, detected QA database host binding as **PUBLIC_BIND**, and confirmed \`database:postgres\` with \`user_tables:0\`. It then exited **2** because the script queried \`supabase_migrations.schema_migrations\` directly and the database-only CLI bootstrapped instance did **not** contain that relation. **No archived snapshot or RLG migration SQL was executed**.

Fixed at \`e2cf310\`: the preflight now checks whether \`supabase_migrations.schema_migrations\` exists by \`to_regclass\`. If absent, it reports an uninitialized CLI migration-history table and proceeds with other read-only checks; if present, it verifies **zero rows** before permitting replay; any errors or nonempty history remain blockers. It does **not** create the metadata table or change application history. The PUBLIC_BIND denial for \`--apply\` is unchanged.

Run **read-only only** after updating to current draft branch head:

\`\`\`bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash -n tests/db/run-guarded-qa-history-replay.sh
bash tests/db/run-guarded-qa-history-replay.sh --check
echo "Historical replay preflight exit: $?"
\`\`\`

**Do not invoke \`--apply\`** while the QA database remains published at \`0.0.0.0:55422\` / \`[::]:55422\` with development credentials. That network safety gate must be addressed separately before archival data or historical public grants are replayed.
