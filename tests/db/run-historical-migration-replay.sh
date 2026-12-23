#!/usr/bin/env bash
# Full historical migration provenance gate. Strictly isolated local database.
# No synthetic fixture, hosted credentials, dotenv loading, or paid resources.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

command -v docker >/dev/null || { echo "[REPLAY] Docker CLI required" >&2; exit 2; }
command -v node >/dev/null || { echo "[REPLAY] Node.js required" >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "[REPLAY] Start Colima or Docker Desktop" >&2; exit 2; }
if [[ "${DOCKER_HOST:-}" == tcp://* || "${DOCKER_HOST:-}" == ssh://* ]]; then
 echo "[REPLAY] Refusing remote Docker" >&2; exit 2
fi
DOCKER_ENDPOINT="$(docker context inspect --format '{{ .Endpoints.docker.Host }}' 2>/dev/null || true)"
if [[ -n "$DOCKER_ENDPOINT" && "$DOCKER_ENDPOINT" != unix://* ]]; then
 echo "[REPLAY] Refusing non-local Docker context" >&2; exit 2
fi
for name in SUPABASE_URL SUPABASE_SERVICE_ROLE_KEY DATABASE_URL DIRECT_URL VERCEL VERCEL_ENV RLG_PRODUCTION_SUPABASE_REF RLG_PREVIEW_SUPABASE_REF; do
 if [[ -n "${!name:-}" ]]; then
  echo "[REPLAY] Refusing inherited hosted or database environment: $name" >&2
  exit 2
 fi
done
for dotenv in .env .env.local .env.production .env.production.local; do
 if [[ -e "$dotenv" ]]; then echo "[REPLAY] Refusing repository dotenv: $dotenv" >&2; exit 2; fi
done

mapfile_compat() {
 # macOS Bash 3.2 lacks mapfile; use a newline-safe read loop below.
 :
}
MIGRATIONS=()
while IFS= read -r path; do
 MIGRATIONS+=("$path")
done < <(find supabase/migrations -maxdepth 1 -type f -name '*.sql' | LC_ALL=C sort)
if (( ${#MIGRATIONS[@]} == 0 )); then
 echo "[REPLAY] BLOCKED: No migrations found" >&2; exit 1
fi
for path in "${MIGRATIONS[@]}"; do
 case "${path##*/}" in
  [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]_*.sql) ;;
  *) echo "[REPLAY] BLOCKED: invalid migration filename $path" >&2; exit 1 ;;
 esac
done

RUN="rlg-historical-replay-$(date +%s)-$$"
NET="$RUN-net"
PG="$RUN-db"
TMP="$(mktemp -d)"
cleanup() {
 docker rm -f "$PG" >/dev/null 2>&1 || true
 docker network rm "$NET" >/dev/null 2>&1 || true
 rm -rf "$TMP"
 echo "[REPLAY] Disposable database and network removed"
}
trap cleanup EXIT
printf '[REPLAY] Applying %s migrations to a blank local PostgreSQL 17 database\n' "${#MIGRATIONS[@]}"
docker network create "$NET" >/dev/null
docker run --rm -d --name "$PG" --network "$NET" \
 -e POSTGRES_PASSWORD=disposable-not-for-hosting -e POSTGRES_DB=rlg_historical_replay \
 postgres:17 >/dev/null
READY=0
for _ in $(seq 1 90); do
 if docker exec "$PG" psql -X -U postgres -d rlg_historical_replay -Atqc 'select 1' 2>/dev/null | grep -qx 1; then
  READY=1; break
 fi
 sleep 1
done
if [[ "$READY" != 1 ]]; then
 echo "[REPLAY] BLOCKED: local PostgreSQL startup failed" >&2; exit 1
fi
: > "$TMP/results.txt"

# Optional, explicitly diagnostic and disposable historical structure probe.
# The default mode remains blank replay and MUST continue to fail when early
# schema dependencies are missing. This is never a production migration.
if [[ "${RLG_STRUCTURAL_BASELINE_DIAGNOSTIC:-}" == "1" ]]; then
 echo "[REPLAY] DIAGNOSTIC ONLY: derive historical tables/keys/indexes without grants"
 node tests/db/extract-structural-baseline.mjs "$TMP/historical-structure.sql"
 if ! docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 \
   -U postgres -d rlg_historical_replay \
   < "$TMP/historical-structure.sql" > "$TMP/structure.out" 2> "$TMP/structure.err"; then
  echo "[REPLAY] BLOCKED: diagnostic structural baseline failed" >&2
  sed -n '1,35p' "$TMP/structure.err" >&2
  exit 1
 fi
 echo "[REPLAY] DIAGNOSTIC STRUCTURE ONLY: NOT SUPABASE VERIFIED"
fi

for file in "${MIGRATIONS[@]}"; do
 echo "[REPLAY] Apply $file"
 if docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 \
  -U postgres -d rlg_historical_replay \
  < "$file" > "$TMP/stdout" 2> "$TMP/stderr"; then
  printf 'PASS %s\n' "$file" >> "$TMP/results.txt"
 else
  printf 'FAIL %s\n' "$file" >> "$TMP/results.txt"
  echo "[REPLAY] BLOCKED: first unreplayable migration: $file" >&2
  echo "[REPLAY] PostgreSQL error (first 35 lines):" >&2
  sed -n '1,35p' "$TMP/stderr" >&2
  echo "[REPLAY] IMPORTANT: blank PostgreSQL is not a complete Supabase local stack." >&2
  echo "[REPLAY] A failure involving Supabase-managed roles/extensions needs a" >&2
  echo "[REPLAY] separate isolated Supabase CLI full-stack replay before release." >&2
  exit 1
 fi
done
echo "[REPLAY] Historical migration SQL applied on blank local PostgreSQL."
echo "[REPLAY] NOT VERIFIED: Supabase Auth roles, extensions, hosted RLS or real identities."
echo "[REPLAY] Release remains NO-GO."
