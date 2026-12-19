#!/usr/bin/env bash
# Inventory and replay ALL repository migration SQL on a fresh offline PG17.
# This is a diagnostic of plain PostgreSQL replay, NOT proof of full Supabase
# bootstrap compatibility (auth/storage/realtime platform schemas may be absent).
# The test never contacts hosted Supabase, publishes ports or resets local stacks.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
command -v docker >/dev/null || { echo "[HISTORY] Docker CLI missing" >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "[HISTORY] Start Colima or Docker" >&2; exit 2; }
if [[ "${DOCKER_HOST:-}" == tcp://* || "${DOCKER_HOST:-}" == ssh://* ]]; then
 echo "[HISTORY] Refusing non-local Docker daemon" >&2; exit 2
fi
ENDPOINT="$(docker context inspect --format '{{ .Endpoints.docker.Host }}' 2>/dev/null || true)"
if [[ -n "$ENDPOINT" && "$ENDPOINT" != unix://* ]]; then
 echo "[HISTORY] Refusing remote Docker context" >&2; exit 2
fi
if [[ -n "${VERCEL:-}" || "${VERCEL_ENV:-}" || "${SUPABASE_DB_URL:-}" ]]; then
 echo "[HISTORY] Refusing inherited hosted deployment settings" >&2; exit 2
fi
DIR="$ROOT/supabase/migrations"
test -d "$DIR" || { echo "[HISTORY] No migration directory" >&2; exit 2; }
TMP="$(mktemp -d)"
NAME="rlg-history-$(date +%s)-$$"
cleanup() {
 docker rm -f "$NAME" >/dev/null 2>&1 || true
 rm -rf "$TMP"
 echo "[HISTORY] Disposable database removed"
}
trap cleanup EXIT INT TERM
# File names must have 14 digit versions, and duplicates fail before any DB work.
find "$DIR" -maxdepth 1 -type f -name '*.sql' -print | LC_ALL=C sort > "$TMP/all.txt"
TOTAL="$(wc -l < "$TMP/all.txt" | tr -d ' ')"
if [[ "$TOTAL" -lt 3 ]]; then
 echo "[HISTORY] Less than three migration SQL files; cannot assert history completeness" >&2; exit 2
fi
awk -F / '{print $NF}' "$TMP/all.txt" | while IFS= read -r file; do
 if [[ ! "$file" =~ ^[0-9]{14}_[a-zA-Z0-9_-]+[.]sql$ ]]; then
   echo "[HISTORY] Unsupported migration name: $file" >&2
   exit 2
 fi
done
awk -F / '{print $NF}' "$TMP/all.txt" | cut -c 1-14 | uniq -d > "$TMP/duplicates.txt"
if [[ -s "$TMP/duplicates.txt" ]]; then
 echo "[HISTORY] Duplicate migration timestamps detected" >&2
 exit 2
fi
echo "[HISTORY] Inventory: $TOTAL ordered SQL migration files"
echo "[HISTORY] Oldest: $(basename "$(head -n 1 "$TMP/all.txt")")"
echo "[HISTORY] Latest: $(basename "$(tail -n 1 "$TMP/all.txt")")"
echo "[HISTORY] Starting disposable offline PostgreSQL 17; no network / ports"
docker run -d --rm --name "$NAME" --network none \
 -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=local-only-do-not-reuse \
 -e POSTGRES_DB=rlg_full_history_diagnostic postgres:17 >/dev/null
READY=0
for _ in $(seq 1 90); do
 if docker logs "$NAME" 2>&1 | grep -q 'PostgreSQL init process complete; ready for start up.' &&
    docker exec "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_full_history_diagnostic -Atqc 'select 1' 2>/dev/null | grep -qx 1; then
   READY=1;break
 fi
 sleep 1
done
if [[ "$READY" != 1 ]]; then
 echo "[HISTORY] Disposable database failed to start" >&2
 docker logs "$NAME" 2>&1 | tail -n 35 >&2 || true
 exit 1
fi
APPLIED=0
while IFS= read -r file; do
 name="$(basename "$file")"
 if docker exec -i "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_full_history_diagnostic < "$file" > "$TMP/current.log" 2>&1; then
  APPLIED=$((APPLIED+1))
  echo "[HISTORY] PASS $name"
 else
  echo "[HISTORY] STOP after $APPLIED of $TOTAL: $name" >&2
  echo "[HISTORY] First SQL error from disposable database:" >&2
  tail -n 22 "$TMP/current.log" >&2
  echo "[HISTORY] This may be missing Supabase platform bootstrap, migration dependency/order, or a real SQL incompatibility." >&2
  echo "[HISTORY] NOT VERIFIED: complete Supabase migration replay." >&2
  exit 1
 fi
done < "$TMP/all.txt"
echo "[HISTORY] PASS $APPLIED/$TOTAL SQL migrations on plain offline PG17"
echo "[HISTORY] NOT VERIFIED: Supabase platform-managed roles/extensions/auth/storage, RLS API integration, hosted privileges."
