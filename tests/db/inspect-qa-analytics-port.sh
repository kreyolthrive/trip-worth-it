#!/usr/bin/env bash
# Read-only macOS/Docker port conflict inspection for PR10 isolated QA.
# Does not stop, reset, kill, or modify any process or container.
set -euo pipefail
PROJECT="rlg-pr10-isolated-qa-20261219"
CFG="$HOME/$PROJECT/supabase/config.toml"
[[ -f "$CFG" && ! -L "$CFG" ]] || { echo "[PORT FORENSICS] Dedicated config unavailable" >&2; exit 2; }
grep -Fxq "project_id = \"$PROJECT\"" "$CFG" || { echo "[PORT FORENSICS] Wrong project ID" >&2; exit 2; }
command -v docker >/dev/null || { echo "[PORT FORENSICS] Docker missing" >&2; exit 2; }
command -v lsof >/dev/null || { echo "[PORT FORENSICS] lsof missing" >&2; exit 2; }
echo "[PORT FORENSICS] Host listeners on QA Analytics port 55427:"
lsof -nP -iTCP:55427 -sTCP:LISTEN || true
echo "[PORT FORENSICS] Docker containers publishing QA Analytics host port:"
docker ps --format '{{.Names}}|{{.Ports}}' | grep -F '55427' || echo "[PORT FORENSICS] No running Docker container advertises 55427"
echo "[PORT FORENSICS] QA containers, including stopped:"
docker ps -a --format '{{.Names}}|{{.Status}}' | grep -F "_$PROJECT|" || echo "[PORT FORENSICS] None"
echo "[PORT FORENSICS] QA named volumes:"
docker volume ls --format '{{.Name}}' | grep -F "$PROJECT" || echo "[PORT FORENSICS] None"
echo "[PORT FORENSICS] QA named networks:"
docker network ls --format '{{.Name}}' | grep -F "$PROJECT" || echo "[PORT FORENSICS] None"
echo "[PORT FORENSICS] Existing auth-stack containers:"
docker ps --format '{{.Names}}' | grep -F 'auth-stack' || true
echo "[PORT FORENSICS] READ-ONLY COMPLETE. Do not terminate listeners without ownership confirmation."
