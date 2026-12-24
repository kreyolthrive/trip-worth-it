# Rider Local Guide — Isolated Supabase CLI v2.122.0 preflight

**Status:** owner environment reviewed December 24, 2026; safe startup not yet performed; production NO-GO.

## Owner Mac observations

- `supabase --version` returned **2.122.0**. A CLI 3.8.0 update is advertised but is NOT required as a prerequisite for this diagnostic, and should not be mixed with the migration replay investigation.
- `supabase start --help` lists `--exclude` and `--workdir`. We must use flags supported by this CLI version rather than examples for another version.
- `supabase status` reported **Not linked**, followed by failure to connect to `unix:///Users/jessicacompere/.colima/default/docker.sock`. This is a stopped Docker daemon, **not** evidence that the database or migrations are defective.
- The checked-in `supabase/config.toml` includes deprecated `[inbucket]` configuration. Preserve the working production repo; do not migrate its configuration during the replay experiment.

## Preconditions (no cloud project)

1. Start `colima`, then verify `docker info` responds locally.
2. Inspect existing containers and their port bindings BEFORE starting any Supabase service. In particular, ensure the existing isolated QA database, any previous Supabase project and its Docker volumes are preserved.
3. Create a NEW temporary directory **outside the Git checkout**, for example `/tmp/rlg-supabase-replay-<unique-id>`. Use a distinct local project ID and non-conflicting ports in its own `supabase/config.toml`; do not reuse the repo's `trip-worth-it` local project ID or port 54322.
4. Run `supabase init` only in that new directory. It is a local operation, not a cloud link. Verify `supabase start --help`, `supabase status --help` and `supabase stop --help` from that workdir before using options. Never use `supabase link`, `supabase db push`, remote migrations, hosted project IDs, service-role keys or database passwords from production.
5. Start the isolated **local** stack with only the services required for the intended test. If needing real managed roles/Auth, do **not** exclude `gotrue` or the database. Bind services locally and prevent public access.
6. Confirm from a direct database query that `anon`, `authenticated` and `service_role` are actually present with intended properties before attempting any historical migrations. Their existence is not proof of correct grants.
7. Run the structural historical extraction in a disposable location and apply it to the ISOLATED local database only, then the eight versioned SQL migrations in chronological order with `ON_ERROR_STOP=1`. Avoid running the repo's standard `supabase db reset` prematurely: without a reviewed baseline in the migration chain it will start with the monetization migration and fail. **No schema writes to any pre-existing or hosted environment.**
8. Audit final effective table, column, view, function, schema, and default privileges; inspect `pg_policies`, `pg_class.relrowsecurity`, `pg_proc.prosecdef`, `pg_roles.rolbypassrls`, and actual `has_*_privilege` results from distinct low-privilege roles.
9. Shut down only the new isolated local stack, confirming that pre-existing QA containers and volumes remain intact.

## Minimal operator environment check (safe now)

```bash
cd ~/rlg-pr10-local-qa
colima start
docker info --format '{{.ServerVersion}}'
docker context inspect --format '{{ .Endpoints.docker.Host }}'
docker ps --format 'table {{.Names}}\t{{.Ports}}'
supabase --version
supabase status
```

**IMPORTANT:** `supabase status` in the repository reports the current project's status only; `Not linked` is not a guarantee that the Docker context is isolated. Do not invoke `supabase start` from the repository root: the repository config may share project identity or ports with older QA resources.

## Verification gates

- **Preflight only:** Docker local availability and container inventory captured.
- **Full stack ready:** isolated Supabase CLI project with separate ID and ports, managed roles confirmed, no production or preexisting QA container touched.
- **Historical SQL replay:** eight migrations applied after reviewed structural baseline, no placeholders or blanket permission grants.
- **Security audit:** deny anon/authenticated application contact access, privileged RPC and admin writes; verify reviewer/approver separation and RLS.
- **Hosted identity gate:** separately validate actual human operator login in an independently approved hosted preview.

The report remains **NO-GO** until all relevant gates have independent evidence. This runbook creates no production migration.
