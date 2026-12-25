#!/usr/bin/env bash
# DIAGNOSTIC ONLY: exact historic baseline + all 8 migrations on a disposable DB.
# No host-published ports, no network, no linked Supabase project, no permanent data.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
command -v docker >/dev/null || { echo "[HISTORY] FAIL Docker missing"; exit 2; }
docker info >/dev/null 2>&1 || { echo "[HISTORY] FAIL local Docker unavailable"; exit 2; }
if [[ "${DOCKER_HOST:-}" == tcp://* || "${DOCKER_HOST:-}" == ssh://* ]]; then
 echo "[HISTORY] FAIL remote Docker host refused"; exit 2
fi
endpoint="$(docker context inspect --format '{{ .Endpoints.docker.Host }}' 2>/dev/null || true)"
if [[ -n "$endpoint" && "$endpoint" != unix://* ]]; then
 echo "[HISTORY] FAIL nonlocal Docker context refused"; exit 2
fi
if [[ -n "${VERCEL:-}" || -n "${VERCEL_ENV:-}" || -n "${SUPABASE_DB_URL:-}" || -n "${DATABASE_URL:-}" ]]; then
 echo "[HISTORY] FAIL inherited hosted credentials/environment"; exit 2
fi
python3 tests/db/audit-migration-integrity.py >/dev/null
SNAPSHOT="supabase/schema-snapshots/20260819145556_remote_schema.sql"
test -f "$SNAPSHOT" || { echo "[HISTORY] FAIL baseline snapshot missing"; exit 2; }
IMAGE="${RLG_HISTORY_IMAGE:-postgres:17}"
if [[ -z "$IMAGE" || "$IMAGE" == *[[:space:]]* ]]; then
 echo "[HISTORY] FAIL invalid image reference"; exit 2
fi
docker image inspect "$IMAGE" >/dev/null 2>&1 || { echo "[HISTORY] FAIL image '$IMAGE' not cached; refusing image pull"; exit 2; }
echo "[HISTORY] Using locally cached image: $IMAGE"
if [[ "$IMAGE" == "postgres:17" ]]; then
 echo "[HISTORY] WARNING plain postgres:17 is known to lack supabase_vault; supply RLG_HISTORY_IMAGE for a compatible image"
fi
RUN="rlg-history-$PPID-$$"
PG="$RUN-db"
DB="rlg_history_qa"
TMP="$(mktemp -d)"
cleanup() {
 docker rm -f "$PG" >/dev/null 2>&1 || true
 rm -rf "$TMP"
 echo "[HISTORY] Disposable container/data removed"
}
trap cleanup EXIT
echo "[HISTORY] Starting network-disabled disposable PostgreSQL 17, no published ports"
docker run -d --name "$PG" --network none \
 -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=throwaway-local-only \
 -e "POSTGRES_DB=$DB" --pull never "$IMAGE" >/dev/null
ready=0
for _ in $(seq 1 60); do
 state="$(docker inspect --format '{{.State.Status}}' "$PG" 2>/dev/null || true)"
 if [[ "$state" == "exited" || "$state" == "dead" || "$state" == "" ]]; then
  echo "[HISTORY] BLOCKED: disposable image process exited before database readiness (state=$state)" >&2
  docker inspect --format '[HISTORY] container exit={{.State.ExitCode}} error={{.State.Error}}' "$PG" >&2 || true
  docker logs "$PG" 2>&1 | tail -n 50 >&2 || true
  exit 1
 fi
 if docker exec "$PG" psql -X -U postgres -d "$DB" -v ON_ERROR_STOP=1 -Atqc 'select current_database()' 2>/dev/null | grep -qx "$DB"; then ready=1; break; fi
 sleep 1
done
if [[ "$ready" != 1 ]]; then
 echo "[HISTORY] FAIL target database never became queryable" >&2
 docker inspect --format '[HISTORY] container state={{.State.Status}} exit={{.State.ExitCode}} error={{.State.Error}}' "$PG" >&2 || true
 docker logs "$PG" 2>&1 | tail -n 50 >&2 || true
 exit 1
fi
echo "[HISTORY] PASS target database accepts queries"
apply() {
 echo "[HISTORY] Applying exact $1"
 if ! docker exec -i "$PG" psql -X -U postgres -d "$DB" -v ON_ERROR_STOP=1 \
   < "$1" > "$TMP/apply.log" 2>&1; then
   echo "[HISTORY] BLOCKED: SQL replay failed at $1"
   tail -n 35 "$TMP/apply.log"
   echo "[HISTORY] This may be a missing Supabase-specific extension, role, publication or schema prerequisite."
   return 1
 fi
}
echo "[HISTORY] Provisioning only built-in QA roles/schemas; no synthetic business tables"
docker exec -i "$PG" psql -X -U postgres -d "$DB" -v ON_ERROR_STOP=1 <<'SQL' > "$TMP/bootstrap.log"
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE SCHEMA IF NOT EXISTS vault;
SQL
apply "$SNAPSHOT"
count=0
while IFS= read -r migration; do
 apply "$migration"
 count=$((count+1))
done < <(find supabase/migrations -maxdepth 1 -type f -name '*.sql' | LC_ALL=C sort)
if [[ "$count" -ne 8 ]]; then
 echo "[HISTORY] FAIL expected 8 migrations, applied $count"; exit 1
fi
echo "[HISTORY] PASS historic snapshot plus 8 SQL migrations in disposable PostgreSQL"
echo "[HISTORY] NOTE PostgreSQL-only parity is not Supabase hosted/Auth/extension validation"
docker exec "$PG" psql -X -U postgres -d "$DB" -v ON_ERROR_STOP=1 -Atqc \
 "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p')" \
 | sed 's/^/[HISTORY] public table count: /'
