#!/usr/bin/env bash
# Inspect an ALREADY-RUNNING, explicitly named QA Supabase stack.
# Read-only: does NOT start/stop/reset containers or run schema migrations.
set -euo pipefail
PROJECT="rlg-pr10-isolated-qa-20261219"
CONTAINER="supabase_db_$PROJECT"
CFG="$HOME/$PROJECT/supabase/config.toml"
command -v docker >/dev/null || { echo "[QA INSPECT] Docker CLI missing" >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "[QA INSPECT] Docker daemon missing" >&2; exit 2; }
[[ -f "$CFG" && ! -L "$CFG" ]] || { echo "[QA INSPECT] QA config missing/symlinked" >&2; exit 2; }
grep -Fxq "project_id = \"$PROJECT\"" "$CFG" || {
 echo "[QA INSPECT] Project ID mismatch" >&2; exit 2
}
if ! docker ps --format '{{.Names}}' | grep -Fxq "$CONTAINER"; then
 echo "[QA INSPECT] Isolated QA database is not running" >&2; exit 1
fi
echo "[QA INSPECT] Running QA containers (names only):"
docker ps --format '{{.Names}}' | grep -F "_$PROJECT" || true
echo "[QA INSPECT] Existing auth-stack containers (names only):"
docker ps --format '{{.Names}}' | grep -F 'auth-stack' || true
echo "[QA INSPECT] QA PostgreSQL container status and host ports:"
docker inspect --format '[QA INSPECT] state={{.State.Status}} health={{if .State.Health}}{{.State.Health.Status}}{{else}}not-configured{{end}} ports={{json .NetworkSettings.Ports}}' "$CONTAINER"
echo "[QA INSPECT] Checking QA database roles, schemas and RLG table presence (SELECT only)"
# Run as the CLI-created local postgres role, inside the exact QA database container.
docker exec "$CONTAINER" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -Atqc "
select 'role:' || name || ':' || (to_regrole(name) is not null)::text
from (values ('anon'),('authenticated'),('service_role'),('supabase_admin')) as r(name);
select 'schema:' || name || ':' || (to_regnamespace(name) is not null)::text
from (values ('auth'),('storage'),('extensions'),('vault')) as s(name);
select 'public_table:' || name || ':' || (to_regclass('public.' || name) is not null)::text
from (values ('drivers'),('rlg_businesses'),('business_actions'),('rlg_vehicle_placements')) as t(name);
"
echo "[QA INSPECT] READ-ONLY COMPLETE. No archived snapshot or migrations applied."
