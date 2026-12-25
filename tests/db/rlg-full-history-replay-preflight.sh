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
snapshot="supabase/schema-snapshots/20260819145556_remote_schema.sql"
if [[ -f "$snapshot" ]]; then
  echo "[REPLAY] HISTORICAL SNAPSHOT CANDIDATE: $snapshot (NOT a migration; must be replay-validated)"
else
  echo "[REPLAY] BLOCKED: expected historical baseline snapshot not present"
fi
blocked=0
for table in drivers rlg_businesses business_actions; do
  files="$(grep -liE "create[[:space:]]+table([[:space:]]+if[[:space:]]+not[[:space:]]+exists)?[[:space:]]+(public\\.)?\"?$table\"?([[:space:]]|\\()" supabase/migrations/*.sql 2>/dev/null || true)"
  if [[ -z "$files" ]]; then
    echo "[REPLAY] BLOCKED: baseline table creation missing from migrations: public.$table"
    if [[ -f "$snapshot" ]] && grep -qiE "CREATE TABLE IF NOT EXISTS \"public\"\\.\"$table\"" "$snapshot"; then
      echo "[REPLAY] SNAPSHOT contains candidate definition for public.$table"
    fi
    blocked=1
  else
    echo "[REPLAY] Creation candidate for public.$table: $files"
  fi
done
if [[ ! -f supabase/seed.sql ]]; then
  echo "[REPLAY] BLOCKED: supabase/seed.sql referenced by config but absent; isolated reset needs seed disabled or reviewed seed."
  blocked=1
fi
echo "[REPLAY] This command did not create, reset, or modify any database."
if [[ "$blocked" -ne 0 ]]; then
  echo "[REPLAY] FAIL-CLOSED: full-history replay prerequisites are not satisfied"
  exit 3
fi
echo "[REPLAY] PASS: preliminary file prerequisites found (full replay NOT run)"
