#!/usr/bin/env bash
# Inspect whether the independent PR10 QA stack left persistent Docker volumes.
# No SQL, no secrets, no Supabase CLI start/stop/reset, no Docker mutations.
set -euo pipefail
PROJECT="rlg-pr10-isolated-qa-20261219"
DIR="$HOME/$PROJECT"
CFG="$DIR/supabase/config.toml"
command -v docker >/dev/null || { echo "[QA STATE] Docker missing" >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "[QA STATE] Docker daemon unavailable" >&2; exit 2; }
[[ -f "$CFG" && ! -L "$CFG" ]] || { echo "[QA STATE] Isolated regular config missing" >&2; exit 2; }
grep -Fxq "project_id = \"$PROJECT\"" "$CFG" || { echo "[QA STATE] Project identity mismatch" >&2; exit 2; }
echo "[QA STATE] All isolated QA containers, including stopped:"
docker ps -a --format '{{.Names}}|{{.Status}}' | grep -F "_$PROJECT|" || echo "[QA STATE] No QA containers"
echo "[QA STATE] Docker volumes associated with QA project (names only):"
# docker volume ls does not print volume contents, passwords, or mounted files.
docker volume ls --format '{{.Name}}' | grep -F "$PROJECT" || echo "[QA STATE] No QA-named volumes"
echo "[QA STATE] Docker networks associated with QA project (names only):"
docker network ls --format '{{.Name}}' | grep -F "$PROJECT" || echo "[QA STATE] No QA-named networks"
echo "[QA STATE] Separate existing auth-stack containers:"
docker ps --format '{{.Names}}' | grep -F 'auth-stack' || echo "[QA STATE] WARNING: auth-stack not found"
echo "[QA STATE] Dedicated directory entries only (no contents):"
find "$DIR/supabase/.temp" -maxdepth 2 -mindepth 1 -type d -print 2>/dev/null || true
echo "[QA STATE] READ-ONLY COMPLETE. Do not delete/recreate DB volume based solely on names."
