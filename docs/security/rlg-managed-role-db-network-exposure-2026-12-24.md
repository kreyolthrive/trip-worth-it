# Rider Local Guide — Isolated managed-role milestone and host bind exposure

**Observed:** December 24, 2026. **Status:** managed roles verified, security exposure needs containment. **Release:** NO-GO.

## Owner-verified startup

The owner started only the database using Supabase CLI v2.122.0:

```bash
supabase start --workdir /tmp/rlg-supabase-replay.CJyBPo \
  --exclude gotrue,realtime,storage-api,imgproxy,kong,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
```

The independent project `rlg-history-replay-dec24` initialized and `supabase status` reported local development setup running, `Not linked`, database `127.0.0.1:55432`. Existing `auth-stack` and `rlg-pr10-isolated-qa-20261219` containers remained running.

PostgreSQL `pg_roles` confirmed:
- `anon`: NOLOGIN, NOBYPASSRLS
- `authenticated`: NOLOGIN, NOBYPASSRLS
- `service_role`: NOLOGIN, BYPASSRLS

These are genuine Supabase-managed roles, **not** synthetic mocks. No Rider Local Guide historical schema replay was performed in this new database.

## Immediate security blocker — network exposure

Despite the CLI presenting a loopback connection URL, actual `docker ps` shows:

```
supabase_db_rlg-history-replay-dec24 0.0.0.0:55432->5432/tcp, [::]:55432->5432/tcp
```

CLI warning states services bind to `0.0.0.0`; default local username/password is `postgres/postgres`. This potentially exposes Postgres to reachable networks. The safe immediate action is:

```bash
supabase stop --project-id rlg-history-replay-dec24
docker ps --format 'table {{.Names}}\t{{.Ports}}'
```

The user should confirm the new database is stopped and the existing QA and Auth stacks remain. Do **not** use `--all` or `--no-backup`, delete volumes/images, stop unrelated containers, or connect to the hosted Supabase project.

## Subsequent engineering gate

Do not restart with the same external default-password binding. Prefer an explicitly loopback-restricted Docker publication with demonstrable `127.0.0.1:55432` in `docker ps` and `lsof`, or an isolated database accessible only inside a private Docker network. Review CLI and Docker configuration and validate real bind behavior; the CLI's printed loopback connection URL is insufficient evidence.

Only after host exposure is resolved, run the recovered structural baseline plus eight chronological SQL migrations in the new local database, capture the first error and independent effective RLS/grant results. Real operator Auth remains a separate gate as GoTrue was excluded. **No production SQL, customer data, payments, driver rewards or QR rollout authorized.**
