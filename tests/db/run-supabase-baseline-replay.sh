#!/usr/bin/env bash
# Reconstruct Rider Local Guide's archived baseline and all tracked migrations
# inside a fresh, single-use Supabase PostgreSQL image. Never touch local
# Supabase CLI stacks, existing Docker containers, named volumes, or the cloud.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

SNAP="supabase/schema-snapshots/20260819145556_remote_schema.sql"
MIGRATIONS="supabase/migrations"
IMAGE="public.ecr.aws/supabase/postgres:17.11.0.006"

command -v docker >/dev/null || { echo "[REPLAY] Docker CLI required" >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "[REPLAY] Local Docker unavailable; start Colima" >&2; exit 2; }
test -f "$SNAP" || { echo "[REPLAY] Missing archived schema snapshot" >&2; exit 2; }
test -d "$MIGRATIONS" || { echo "[REPLAY] Missing migrations directory" >&2; exit 2; }

# Explicitly prohibit remote daemons and any inherited hosted Supabase context.
if [[ "${DOCKER_HOST:-}" == tcp://* || "${DOCKER_HOST:-}" == ssh://* ]]; then
 echo "[REPLAY] Refusing remote Docker" >&2; exit 2
fi
ENDPOINT="$(docker context inspect --format '{{ .Endpoints.docker.Host }}' 2>/dev/null || true)"
if [[ -n "$ENDPOINT" && "$ENDPOINT" != unix://* ]]; then
 echo "[REPLAY] Refusing non-local Docker context" >&2; exit 2
fi
if [[ -n "${SUPABASE_DB_URL:-}" || -n "${SUPABASE_ACCESS_TOKEN:-}" || -n "${VERCEL_ENV:-}" || -n "${VERCEL:-}" ]]; then
 echo "[REPLAY] Refusing inherited cloud credentials/environment" >&2; exit 2
fi

TMP="$(mktemp -d)"
NAME="rlg-baseline-$(date +%s)-$$"
cleanup() {
 docker rm -f "$NAME" >/dev/null 2>&1 || true
 rm -rf "$TMP"
 echo "[REPLAY] Single-use container and local logs removed"
}
trap cleanup EXIT INT TERM

find "$MIGRATIONS" -maxdepth 1 -type f -name '*.sql' -print | LC_ALL=C sort > "$TMP/migrations.txt"
TOTAL="$(wc -l < "$TMP/migrations.txt" | tr -d ' ')"
if [[ "$TOTAL" -lt 8 ]]; then
 echo "[REPLAY] Expected at least 8 SQL migrations; got $TOTAL" >&2; exit 2
fi

echo "[REPLAY] Archived baseline: $(basename "$SNAP")"
echo "[REPLAY] Tracked SQL migrations: $TOTAL"
echo "[REPLAY] Isolated Supabase PostgreSQL image: $IMAGE"
echo "[REPLAY] Docker --network none; no host ports; no volumes"
echo "[REPLAY] Supabase image bootstrap user: supabase_admin (official image default)"
# No docker volume, no docker compose, no Supabase CLI reset/push.
docker run -d --name "$NAME" --network none \
 -e POSTGRES_USER=supabase_admin \
 -e POSTGRES_PASSWORD=single-use-local-only \
 -e PGPASSWORD=single-use-local-only \
 -e POSTGRES_DB=postgres \
 -e PGDATABASE=postgres \
 "$IMAGE" >/dev/null

READY=0
for _ in $(seq 1 100); do
 if docker exec "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -Atqc 'select 1' 2>/dev/null | grep -qx 1; then
  READY=1; break
 fi
 if ! docker inspect --format '{{.State.Running}}' "$NAME" 2>/dev/null | grep -qx true; then break; fi
 sleep 1
done
if [[ "$READY" != 1 ]]; then
 echo "[REPLAY] Supabase PostgreSQL image did not initialize. Capturing state before cleanup:" >&2
 docker inspect --format '[REPLAY] Container state={{.State.Status}} exit={{.State.ExitCode}} error={{.State.Error}}' "$NAME" >&2 || true
 echo "[REPLAY] Image entrypoint/cmd (no environment values):" >&2
 docker image inspect --format '[REPLAY] Entrypoint={{json .Config.Entrypoint}} Cmd={{json .Config.Cmd}}' "$IMAGE" >&2 || true
 echo "[REPLAY] Last 60 lines of container output:" >&2
 docker logs "$NAME" 2>&1 | tail -n 60 >&2 || true
 echo "[REPLAY] STOP: no archived snapshot or SQL migration attempted" >&2
 exit 1
fi
echo "[REPLAY] PASS standalone Supabase PostgreSQL image readiness"

# Inspect platform prerequisites. Do not manufacture empty auth/storage schemas
# or grant broad privileges to make the dump pass.
PREP="$(docker exec "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -Atqc "
 select
 coalesce(to_regnamespace('extensions') is not null,false)::text || ':' ||
 coalesce(to_regnamespace('vault') is not null,false)::text || ':' ||
 coalesce(to_regrole('anon') is not null,false)::text || ':' ||
 coalesce(to_regrole('authenticated') is not null,false)::text || ':' ||
 coalesce(to_regrole('service_role') is not null,false)::text
")"
echo "[REPLAY] Bootstrap extensions-schema:vault-schema:anon:authenticated:service_role=$PREP"
if [[ "$PREP" != "true:true:true:true:true" ]]; then
 echo "[REPLAY] BLOCKED: image missing platform prerequisite; no schema changes made" >&2
 exit 1
fi

echo "[REPLAY] Applying full archived baseline (including historical GRANT statements)"
if ! docker exec -i "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < "$SNAP" > "$TMP/current.log" 2>&1; then
 echo "[REPLAY] BLOCKED at archived snapshot, before migrations:" >&2
 tail -n 28 "$TMP/current.log" >&2
 echo "[REPLAY] No migration claimed as applied; Supabase platform/bootstrap difference possible" >&2
 exit 1
fi
echo "[REPLAY] PASS archived baseline SQL"

APPLIED=0
while IFS= read -r FILE; do
 BASENAME="$(basename "$FILE")"
 if ! docker exec -i "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < "$FILE" > "$TMP/current.log" 2>&1; then
  echo "[REPLAY] STOP at $APPLIED/$TOTAL migrations: $BASENAME" >&2
  tail -n 28 "$TMP/current.log" >&2
  echo "[REPLAY] SQL history is NOT verified; no blanket role/permission changes" >&2
  exit 1
 fi
 APPLIED=$((APPLIED+1))
 echo "[REPLAY] PASS $APPLIED/$TOTAL $BASENAME"
done < "$TMP/migrations.txt"

echo "[REPLAY] PASS archived baseline plus $APPLIED/$TOTAL tracked migrations"
echo "[REPLAY] Inspecting RLS/privilege posture (does NOT automatically imply security approval)"
docker exec "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -P pager=off -Atqc "
select 'RLS:' || schemaname || '.' || tablename || ':' || rowsecurity::text
from pg_tables
where schemaname='public' and tablename in
('drivers','rlg_businesses','rlg_vehicle_placements','rlg_vehicle_assignments','rlg_placement_events')
order by tablename;
select 'PRIV:' || p.rolname || ':' || t.relname ||
':SELECT=' || has_table_privilege(p.rolname,t.oid,'SELECT')::text ||
':INSERT=' || has_table_privilege(p.rolname,t.oid,'INSERT')::text ||
':UPDATE=' || has_table_privilege(p.rolname,t.oid,'UPDATE')::text
from pg_class t cross join pg_roles p
where t.relnamespace='public'::regnamespace
and t.relname in ('drivers','rlg_vehicle_placements','rlg_vehicle_assignments','rlg_placement_events')
and p.rolname in ('anon','authenticated','service_role')
order by t.relname,p.rolname;
select 'RPC:' || p.rolname || ':' ||
       pr.oid::regprocedure::text || ':EXECUTE=' ||
       has_function_privilege(p.rolname,pr.oid,'EXECUTE')::text
from pg_proc pr
join pg_namespace ns on ns.oid=pr.pronamespace
cross join pg_roles p
where ns.nspname='public' and pr.proname='rlg_admin_qa_placement'
and p.rolname in ('anon','authenticated','service_role')
order by p.rolname;
" || {
 echo "[REPLAY] Security inventory query failed; review PostgreSQL diagnostics" >&2
 exit 1
}
echo "[REPLAY] REPLAY COMPLETED; do not treat archived broad grants as approved"
echo "[REPLAY] NOT VERIFIED: Auth/API HTTP, protected operator login, hosted RLS, mobile HTTPS, production"
