# Rider Local Guide — Live local Docker inventory and isolated replay decision

**Captured:** December 24, 2026. **Status:** actual local environment observed, full-stack replay not started. **Production:** NO-GO.

## Owner Mac evidence

Colima restarted successfully. Docker Engine **29.2.1** is available via `unix:///Users/jessicacompere/.colima/default/docker.sock` (local Unix socket).

The owner-reported running containers are:

| Container | Host-port binding | Role |
|---|---|---|
| `supabase_db_rlg-pr10-isolated-qa-20261219` | `127.0.0.1:55422 -> 5432` | Existing RLG local QA database, PRESERVE |
| `supabase_db_auth-stack` | `127.0.0.1:54322 -> 5432` | Separate auth-stack local database, PRESERVE |
| `supabase_kong_auth-stack` | `127.0.0.1:54321 -> 8000` | Separate auth-stack gateway, PRESERVE |
| `supabase_auth_auth-stack` | no published host port | Existing auth service, PRESERVE |
| `supabase_rest_auth-stack` | no published host port | Existing REST service, PRESERVE |
| `supabase_inbucket_auth-stack` | `127.0.0.1:54324 -> 8025` | Existing mail test UI, PRESERVE |

Running `supabase status` from `~/rlg-pr10-local-qa` returned **Not linked**, then `No such container: supabase_db_trip-worth-it`. The checked-in config has `project_id = "trip-worth-it"`; there is no such running project container. This is a **project identity mismatch**, not a reason to stop or mutate other containers.

## Isolation decisions

1. **Never** use `supabase start`, `supabase stop`, `supabase db reset` or `supabase link` from the main repository checkout.
2. Do not reuse or reset `auth-stack`; it is likely a separate experiment and is not disposable evidence for Rider Local Guide. Do not remove `rlg-pr10-isolated-qa-20261219`.
3. Create a unique local project ID, e.g. `rlg-historical-replay-dec24`, in a new folder outside the Git checkout. Check ALL chosen ports against `docker ps` **and** the host's `lsof` or `netstat`. Do not use 54321, 54322, 54324, or 55422.
4. Keep `supabase/config.toml` and `supabase/migrations` in the original repository unchanged. A fresh project can use a new minimal CLI-generated config and its own carefully inspected migration inputs. Avoid launching a second default Supabase stack that conflicts with the observed existing ports.
5. First confirm full CLI 2.122.0 local initialization and stop/start options from `supabase init --help`, `supabase start --help` and `supabase stop --help`; record actual network and project IDs before any action. Do not upgrade the CLI mid-verification.
6. Use `supabase status --workdir <new-dir>` (confirmed `--workdir` global flag) to refer only to the new isolated stack.
7. Once the isolated managed roles and a non-conflicting local database are confirmed, apply the historical structural baseline to that **new local database only** and replay the eight migrations, capturing the first error and effective permission inventory. Explicitly NO-GO even if syntactically successful.

## Next operator checks

```bash
cd ~/rlg-pr10-local-qa
docker ps --format 'table {{.Names}}\t{{.Ports}}'
docker context inspect --format '{{ .Endpoints.docker.Host }}'
supabase init --help
supabase stop --help
lsof -nP -iTCP -sTCP:LISTEN | grep -E ':(54321|54322|54324|55422|55432|55433|55434)\\b' || true
```

These commands inspect the environment only. After confirming exact CLI options and port occupancy, create an isolated workdir and config; never guess a free port based solely on absence from `docker ps`.

**Existing local QA success:** 144 tests / 37 files and full Next.js build at `862d5f5`; no code regression or hosted database change is implied by this inventory.
