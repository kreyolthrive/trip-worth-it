#!/usr/bin/env bash
# Read-only preflight for a clean RLG full-history migration replay.
# Does NOT run Supabase commands that start/reset/link any environment.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
echo "[REPLAY] Read-only full-history prerequisites"
command -v docker >/dev/null || { echo "[REPLAY] Docker CLI missing"; exit 2; }
command -v supabase >/dev/null || { echo "[REPLAY] Supabase CLI missing"; exit 2; }
docker info >/dev/null 2>&1 || { echo "[REPLAY] Local Docker is unavailable"; exit 2; }
if [[ "${DOCKER_HOST:-}" == tcp://* || "${DOCKER_HOST:-}" == ssh://* ]]; then
  echo "[REPLAY] Refuse non-local Docker host"; exit 2
fi
endpoint="$(docker context inspect --format '{{ .Endpoints.docker.Host }}' 2>/dev/null || true)"
if [[ -n "$endpoint" && "$endpoint" != unix://* ]]; then
  echo "[REPLAY] Refuse non-Unix Docker context"; exit 2
fi
echo "[REPLAY] CLI version:"
supabase --version
echo "[REPLAY] Current worktree:"
git status --short
echo "[REPLAY] Historical migrations:"
python3 tests/db/audit-migration-integrity.py
echo "[REPLAY] Active containers: names/ports only"
docker ps --format 'table {{.Names}}\t{{.Ports}}'
echo "[REPLAY] Shared source baseline requirements:"
for table in drivers rlg_businesses business_actions; do
  files="$(grep -liE "create[[:space:]]+table([[:space:]]+if[[:space:]]+not[[:space:]]+exists)?[[:space:]]+(public\\.)?\"?$table\"?([[:space:]]|\\()" supabase/migrations/*.sql 2>/dev/null || true)"
  if [[ -z "$files" ]]; then
    echo "[REPLAY] BASELINE MISSING FROM MIGRATIONS: public.$table"
  else
    echo "[REPLAY] Creation candidate for public.$table: $files"
  fi
done
if [[ ! -f supabase/seed.sql ]]; then
  echo "[REPLAY] Supabase config references seed.sql but it is absent; isolated full Supabase reset needs seed disabled or an approved seed."
fi
echo "[REPLAY] This command did not create, reset, or modify any database."
