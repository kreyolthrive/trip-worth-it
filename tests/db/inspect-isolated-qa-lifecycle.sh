#!/usr/bin/env bash
# Read-only forensics for an intermittent PR10 QA Supabase stack.
# Do not start/stop/reset, do not run SQL migrations, and do not print secrets.
set -euo pipefail
PROJECT="rlg-pr10-isolated-qa-20261219"
DIR="$HOME/$PROJECT"
CFG="$DIR/supabase/config.toml"
command -v docker >/dev/null || { echo "[QA FORENSICS] Docker CLI missing" >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "[QA FORENSICS] Docker daemon unavailable" >&2; exit 2; }
[[ -f "$CFG" && ! -L "$CFG" ]] || { echo "[QA FORENSICS] Dedicated config missing/symlink" >&2; exit 2; }
grep -Fxq "project_id = \"$PROJECT\"" "$CFG" || {
 echo "[QA FORENSICS] Refusing wrong project config" >&2; exit 2
}
echo "[QA FORENSICS] All QA containers (including stopped):"
docker ps -a --format '{{.Names}}|{{.Status}}' | grep -F "_$PROJECT|" || echo "[QA FORENSICS] None retained by Docker"
echo "[QA FORENSICS] Existing auth-stack containers (names and status):"
docker ps --format '{{.Names}}|{{.Status}}' | grep -F 'auth-stack|' || true
echo "[QA FORENSICS] QA container state (bounded, no environment or credentials):"
for name in $(docker ps -a --format '{{.Names}}' | grep -F "_$PROJECT" || true); do
 docker inspect --format '[QA FORENSICS] {{.Name}} status={{.State.Status}} exit={{.State.ExitCode}} health={{if .State.Health}}{{.State.Health.Status}}{{else}}unconfigured{{end}} started={{.State.StartedAt}} finished={{.State.FinishedAt}}' "$name" || true
done
echo "[QA FORENSICS] QA image container logs may include sensitive values; NOT printed."
echo "[QA FORENSICS] Existing dedicated workdir folders (no file contents):"
find "$DIR/supabase" -maxdepth 2 -type d -print | LC_ALL=C sort
echo "[QA FORENSICS] READ-ONLY COMPLETE. Do not start or reset QA until state reviewed."
