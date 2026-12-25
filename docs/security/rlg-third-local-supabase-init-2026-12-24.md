# Rider Local Guide — Safely initialize a third local Supabase project

**December 24, 2026. Draft PR #11 only.** No hosted project, production migration or data change authorized.

The owner confirmed Supabase CLI **2.122.0**, Docker Engine **29.2.1**, Unix socket `/Users/jessicacompere/.colima/default/docker.sock`, existing instances `auth-stack` and `rlg-pr10-isolated-qa-20261219`. Ports 54321, 54322, 54324 and 55422 are already in use. Ports 55432, 55433 and 55434 were not listening during the last check, but their availability must be rechecked before use. `supabase stop` supports `--project-id`, `--no-backup`, and `--all`. **Never use `--all` or `--no-backup` in this workflow.**

## Stage 1 — create a separate local configuration, without starting or modifying containers

```bash
cd ~/rlg-pr10-local-qa
REPLAY_DIR="$(mktemp -d /tmp/rlg-supabase-replay.XXXXXX)"
printf 'Isolated directory: %s\n' "$REPLAY_DIR"
supabase init --workdir "$REPLAY_DIR"
grep -E '^(project_id|port|shadow_port|major_version) *=' "$REPLAY_DIR/supabase/config.toml"
```

The new directory must be distinct from the repository. Do not copy the repository's `supabase/config.toml`, `supabase/.branches`, `supabase/.temp`, or link metadata. The CLI's new default config may use the same project ID derived from the directory, but verify and change it to a unique, non-colliding ID before starting.

## Stage 2 — choose unique ports and validate every active service

Before starting, inspect the new config sections for `[api]`, `[db]`, `[db.pooler]`, `[studio]`, `[inbucket]`/`[local_smtp]`, `[analytics]`, and `[edge_runtime]`. Check every enabled host-facing port in `lsof -nP -iTCP -sTCP:LISTEN` as well as `docker ps`. Use a unique project ID such as `rlg-historical-replay-dec24`; candidate port ranges should be selected after inspection, not assumed free. Avoid 54321, 54322, 54324, 55422 entirely.

**Do not start yet** until the exact generated config keys and port mapping have been reviewed. Starting a second default Supabase stack risks colliding with `auth-stack`.

## Stage 3 — when configuration is verified

Run only `supabase start --workdir "$REPLAY_DIR"` with appropriately excluded *optional* services if needed; retain database and actual managed Auth/roles for the migration security gate. Then verify `supabase status --workdir "$REPLAY_DIR"`, local PostgreSQL managed roles, and exact container names before applying any historical SQL. Stop only with `supabase stop --project-id <unique-new-project-id>` **after** checking the intended target, never with `--all` or `--no-backup`. Preserve preexisting local QA databases.

Next gate is complete eight-migration replay after the recovered structural baseline with RLS and effective-grant evidence. No live RLG merchant approvals or QR distribution.
