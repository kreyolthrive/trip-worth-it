#!/usr/bin/env bash
# Start only the preconfigured, independent local QA Supabase stack.
set -euo pipefail
PROJECT="rlg-pr10-isolated-qa-20261219"
DIR="$HOME/$PROJECT"
CFG="$DIR/supabase/config.toml"
command -v docker >/dev/null || { echo "[QA START] Docker missing" >&2; exit 2; }
command -v supabase >/dev/null || { echo "[QA START] Supabase CLI missing" >&2; exit 2; }
command -v python3 >/dev/null || { echo "[QA START] Python missing" >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "[QA START] Local Docker unavailable" >&2; exit 2; }
VERSION="$(supabase --version 2>/dev/null | head -n 1)"
[[ "$VERSION" == "2.122.0" ]] || { echo "[QA START] Unexpected CLI version: $VERSION" >&2; exit 2; }
[[ -f "$CFG" && ! -L "$DIR" && ! -L "$DIR/supabase" && ! -L "$CFG" ]] || {
 echo "[QA START] Dedicated config missing or symlinked" >&2; exit 2
}
if env | grep -Eq '^(SUPABASE_DB_URL|SUPABASE_ACCESS_TOKEN|VERCEL_ENV|VERCEL)='; then
 echo "[QA START] Refusing inherited cloud environment" >&2; exit 2
fi
if env | grep -Eq '^DOCKER_HOST=(tcp|ssh)://'; then
 echo "[QA START] Refusing remote Docker host" >&2; exit 2
fi
ENDPOINT="$(docker context inspect --format '{{ .Endpoints.docker.Host }}' 2>/dev/null || true)"
[[ "$ENDPOINT" == unix://* ]] || { echo "[QA START] Refusing nonlocal Docker context" >&2; exit 2; }

python3 - "$CFG" "$PROJECT" <<'PY'
from pathlib import Path
import re
import socket
import sys

text = Path(sys.argv[1]).read_text()
project = re.search(r'^project_id\s*=\s*"([^"]+)"\s*$', text, re.M)
if not project or project.group(1) != sys.argv[2]:
    raise SystemExit("[QA START] Incorrect QA project ID")
required = {
    ("api", "port"): 55421,
    ("db", "port"): 55422,
    ("db.pooler", "port"): 55429,
    ("studio", "port"): 55423,
    ("local_smtp", "port"): 55424,
    ("analytics", "port"): 55427,
    ("db", "shadow_port"): 55420,
}
seen = {}
section = None
for line in text.splitlines():
    heading = re.match(r'^\s*\[([^\]]+)\]\s*$', line)
    if heading:
        section = heading.group(1)
        continue
    match = re.match(r'^\s*(port|shadow_port)\s*=\s*(\d+)\s*(?:#.*)?$', line)
    if match:
        key = (section, match.group(1))
        if key in seen:
            raise SystemExit("[QA START] Duplicate port key: " + str(key))
        seen[key] = int(match.group(2))
if seen != required:
    raise SystemExit("[QA START] QA ports differ from approved configuration: " + str(seen))
# Docker publishes service ports on 0.0.0.0, not just 127.0.0.1.
# Check that exact bind target, and refuse any port race/conflict.
for port in required.values():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        try:
            sock.bind(("0.0.0.0", port))
        except OSError as exc:
            raise SystemExit("[QA START] Wildcard host port unavailable: " + str(port) + " " + str(exc))
print("[QA START] PASS isolated identity and seven wildcard IPv4 port checks")
PY
if [[ -d "$DIR/supabase/migrations" ]] && find "$DIR/supabase/migrations" -maxdepth 1 -type f -name '*.sql' -print -quit | grep -q .; then
 echo "[QA START] Unexpected QA migrations; refusing automatic execution" >&2; exit 2
fi
if [[ -f "$DIR/supabase/seed.sql" ]]; then
 echo "[QA START] Unexpected QA seed file; refusing execution" >&2; exit 2
fi
# Refuse ANY residual QA resources before attempting a clean isolated start.
# This protects against partially initialized services and named data volumes.
if docker ps -a --format '{{.Names}}' | grep -Fq "_$PROJECT"; then
 echo "[QA START] QA containers already exist; inspect them before restarting" >&2; exit 2
fi
if docker volume ls --format '{{.Name}}' | grep -Fq "$PROJECT"; then
 echo "[QA START] QA-named data volume still exists; inspect schema provenance first" >&2; exit 2
fi
if docker network ls --format '{{.Name}}' | grep -Fq "$PROJECT"; then
 echo "[QA START] QA-named Docker network still exists; inspect before startup" >&2; exit 2
fi
echo "[QA START] PASS no residual QA-named containers, volumes or networks"
for name in supabase_rest_auth-stack supabase_inbucket_auth-stack supabase_auth_auth-stack supabase_kong_auth-stack supabase_db_auth-stack; do
 if ! docker ps --format '{{.Names}}' | grep -Fxq "$name"; then
  echo "[QA START] Existing auth-stack changed ($name missing); refusing startup" >&2; exit 2
 fi
done
echo "[QA START] Existing auth-stack containers unchanged by preflight"
echo "[QA START] Starting the dedicated QA workdir in database-only mode"
# Supabase CLI 2.122.0 start --help explicitly lists each excluded service.
# Realtime, pg-meta and Studio failed health checks with ERR_INVALID_PACKAGE_CONFIG
# in their own Node.js image files; they are not needed for SQL replay.
# This is NOT a full-service Supabase Auth/API/Realtime validation.
# Supabase CLI may print secrets. Redact before sharing.
EXCLUDED="gotrue,realtime,storage-api,imgproxy,kong,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor"
supabase start --workdir "$DIR" --output-format text --exclude "$EXCLUDED"
echo "[QA START] Container names:"
docker ps --format '{{.Names}}' | grep -E 'auth-stack|rlg-pr10-isolated-qa-20261219' || true
echo "[QA START] No archived schema or Rider Local Guide SQL applied by this wrapper"
