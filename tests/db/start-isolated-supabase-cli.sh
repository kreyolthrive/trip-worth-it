#!/usr/bin/env bash
# Starts ONLY the already-prepared independent QA Supabase CLI workdir.
# Does not copy/apply archived RLG SQL, stop auth-stack, or access Supabase Cloud.
set -euo pipefail
PROJECT="rlg-pr10-isolated-qa-20261219"
DIR="$HOME/$PROJECT"
CFG="$DIR/supabase/config.toml"
command -v docker >/dev/null || { echo "[QA START] Docker missing" >&2; exit 2; }
command -v supabase >/dev/null || { echo "[QA START] Supabase CLI missing" >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "[QA START] Local Docker daemon unavailable" >&2; exit 2; }
VERSION="$(supabase --version 2>/dev/null | head -n 1)"
[[ "$VERSION" == "2.122.0" ]] || { echo "[QA START] Unexpected CLI version: $VERSION" >&2; exit 2; }
[[ -f "$CFG" && ! -L "$DIR" && ! -L "$DIR/supabase" && ! -L "$CFG" ]] || {
 echo "[QA START] Expected dedicated, non-symlinked QA config not found" >&2; exit 2
}
if [[ -n "${SUPABASE_DB_URL:-}" || -n "${SUPABASE_ACCESS_TOKEN:-}" || -n "${VERCEL_ENV:-}" || -n "${VERCEL:-}" ]]; then
 echo "[QA START] Refusing inherited hosted/cloud environment" >&2; exit 2
fi
if [[ "${DOCKER_HOST:-}" == tcp://* || "${DOCKER_HOST:-}" == ssh://* ]]; then
 echo "[QA START] Refusing remote Docker endpoint" >&2; exit 2
fi
ENDPOINT="$(docker context inspect --format '{{.Endpoints.docker.Host }}' 2>/dev/null || true)"
[[ "$ENDPOINT" == unix://* ]] || { echo "[QA START] Refusing non-Unix Docker context" >&2; exit 2; }
python3 - "$CFG" "$PROJECT" <<'PY'
import pathlib,sys,socket,re
p=pathlib.Path(sys.argv[1])
text=p.read_text()
project=re.search(r'(?m)^project_id\s*=\s*"([^"]+)"\s*
all_ports={55420,*expected.values()}
for port in sorted(all_ports):
 with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:
  try:s.bind(("127.0.0.1",port))
  except OSError as e:raise SystemExit(f"[QA START] Port {port} not available; no containers started: {e}")
print("[QA START] PASS isolated project identity and loopback port check")
PY
if find "$DIR/supabase/migrations" -maxdepth 1 -type f -name '*.sql' -print -quit 2>/dev/null | grep -q .; then
 echo "[QA START] Refusing unexpected QA migration files before baseline evaluation" >&2; exit 2
fi
if [[ -f "$DIR/supabase/seed.sql" ]]; then
 echo "[QA START] Refusing existing seed.sql before explicit review" >&2; exit 2
fi
if docker ps -a --format '{{.Names}}' | grep -Fq "supabase_db_$PROJECT"; then
 echo "[QA START] QA database container already exists; do not double-start" >&2; exit 2
fi
for n in supabase_rest_auth-stack supabase_inbucket_auth-stack supabase_auth_auth-stack supabase_kong_auth-stack supabase_db_auth-stack; do
 if ! docker ps --format '{{.Names}}' | grep -Fxq "$n"; then
  echo "[QA START] Existing auth-stack baseline changed ($n missing). No start." >&2; exit 2
 fi
done
echo "[QA START] Existing auth-stack healthy by container-presence preflight; no modifications"
echo "[QA START] Starting ONLY QA workdir with Supabase CLI 2.122.0"
# Supabase CLI output can print database passwords and service-role keys.
# Keep it private on the operator's terminal; do not paste unredacted output.
supabase start --workdir "$DIR" --output-format text
echo "[QA START] Inspect container names (no keys):"
docker ps --format '{{.Names}}' | grep -E 'auth-stack|rlg-pr10-isolated-qa-20261219' || true
echo "[QA START] Stack startup attempted. Archived baseline and eight RLG migrations NOT applied by this script."
,text)
if not project or project.group(1)!=sys.argv[2]:
 raise SystemExit("[QA START] Wrong QA project identity")
expected={("api","port"):55421,("db","port"):55422,("studio","port"):55423,("local_smtp","port"):55424,("db.pooler","port"):55429,("analytics","port"):55427}
seen={};section=None
for line in text.splitlines():
 m=re.match(r'^\s*\[([^]]+)\]\s*
all_ports={55420,*expected.values()}
for port in sorted(all_ports):
 with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:
  try:s.bind(("127.0.0.1",port))
  except OSError as e:raise SystemExit(f"[QA START] Port {port} not available; no containers started: {e}")
print("[QA START] PASS isolated project identity and loopback port check")
PY
if find "$DIR/supabase/migrations" -maxdepth 1 -type f -name '*.sql' -print -quit 2>/dev/null | grep -q .; then
 echo "[QA START] Refusing unexpected QA migration files before baseline evaluation" >&2; exit 2
fi
if [[ -f "$DIR/supabase/seed.sql" ]]; then
 echo "[QA START] Refusing existing seed.sql before explicit review" >&2; exit 2
fi
if docker ps -a --format '{{.Names}}' | grep -Fq "supabase_db_$PROJECT"; then
 echo "[QA START] QA database container already exists; do not double-start" >&2; exit 2
fi
for n in supabase_rest_auth-stack supabase_inbucket_auth-stack supabase_auth_auth-stack supabase_kong_auth-stack supabase_db_auth-stack; do
 if ! docker ps --format '{{.Names}}' | grep -Fxq "$n"; then
  echo "[QA START] Existing auth-stack baseline changed ($n missing). No start." >&2; exit 2
 fi
done
echo "[QA START] Existing auth-stack healthy by container-presence preflight; no modifications"
echo "[QA START] Starting ONLY QA workdir with Supabase CLI 2.122.0"
# Supabase CLI output can print database passwords and service-role keys.
# Keep it private on the operator's terminal; do not paste unredacted output.
supabase start --workdir "$DIR" --output-format text
echo "[QA START] Inspect container names (no keys):"
docker ps --format '{{.Names}}' | grep -E 'auth-stack|rlg-pr10-isolated-qa-20261219' || true
echo "[QA START] Stack startup attempted. Archived baseline and eight RLG migrations NOT applied by this script."
,line)
 if m:section=m.group(1);continue
 m=re.match(r'^\s*(port|shadow_port)\s*=\s*(\d+)\s*(?:#.*)?
all_ports={55420,*expected.values()}
for port in sorted(all_ports):
 with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:
  try:s.bind(("127.0.0.1",port))
  except OSError as e:raise SystemExit(f"[QA START] Port {port} not available; no containers started: {e}")
print("[QA START] PASS isolated project identity and loopback port check")
PY
if find "$DIR/supabase/migrations" -maxdepth 1 -type f -name '*.sql' -print -quit 2>/dev/null | grep -q .; then
 echo "[QA START] Refusing unexpected QA migration files before baseline evaluation" >&2; exit 2
fi
if [[ -f "$DIR/supabase/seed.sql" ]]; then
 echo "[QA START] Refusing existing seed.sql before explicit review" >&2; exit 2
fi
if docker ps -a --format '{{.Names}}' | grep -Fq "supabase_db_$PROJECT"; then
 echo "[QA START] QA database container already exists; do not double-start" >&2; exit 2
fi
for n in supabase_rest_auth-stack supabase_inbucket_auth-stack supabase_auth_auth-stack supabase_kong_auth-stack supabase_db_auth-stack; do
 if ! docker ps --format '{{.Names}}' | grep -Fxq "$n"; then
  echo "[QA START] Existing auth-stack baseline changed ($n missing). No start." >&2; exit 2
 fi
done
echo "[QA START] Existing auth-stack healthy by container-presence preflight; no modifications"
echo "[QA START] Starting ONLY QA workdir with Supabase CLI 2.122.0"
# Supabase CLI output can print database passwords and service-role keys.
# Keep it private on the operator's terminal; do not paste unredacted output.
supabase start --workdir "$DIR" --output-format text
echo "[QA START] Inspect container names (no keys):"
docker ps --format '{{.Names}}' | grep -E 'auth-stack|rlg-pr10-isolated-qa-20261219' || true
echo "[QA START] Stack startup attempted. Archived baseline and eight RLG migrations NOT applied by this script."
,line)
 if m:
  key=(section,m.group(1))
  if key in seen:raise SystemExit(f"[QA START] Duplicate port key: {key}")
  seen[key]=int(m.group(2))
allowed=set(expected)|{("db","shadow_port")}
if set(seen)-allowed or set(expected)-set(seen):
 raise SystemExit(f"[QA START] Unexpected or missing active port keys: {seen}")
for key,port in expected.items():
 if seen[key]!=port:raise SystemExit(f"[QA START] Wrong port {key}: expected {port}, found {seen[key]}")
if seen.get(("db","shadow_port"),55420)!=55420:
 raise SystemExit("[QA START] Wrong shadow DB port")
all_ports={55420,*expected.values()}
for port in sorted(all_ports):
 with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as s:
  try:s.bind(("127.0.0.1",port))
  except OSError as e:raise SystemExit(f"[QA START] Port {port} not available; no containers started: {e}")
print("[QA START] PASS isolated project identity and loopback port check")
PY
if find "$DIR/supabase/migrations" -maxdepth 1 -type f -name '*.sql' -print -quit 2>/dev/null | grep -q .; then
 echo "[QA START] Refusing unexpected QA migration files before baseline evaluation" >&2; exit 2
fi
if [[ -f "$DIR/supabase/seed.sql" ]]; then
 echo "[QA START] Refusing existing seed.sql before explicit review" >&2; exit 2
fi
if docker ps -a --format '{{.Names}}' | grep -Fq "supabase_db_$PROJECT"; then
 echo "[QA START] QA database container already exists; do not double-start" >&2; exit 2
fi
for n in supabase_rest_auth-stack supabase_inbucket_auth-stack supabase_auth_auth-stack supabase_kong_auth-stack supabase_db_auth-stack; do
 if ! docker ps --format '{{.Names}}' | grep -Fxq "$n"; then
  echo "[QA START] Existing auth-stack baseline changed ($n missing). No start." >&2; exit 2
 fi
done
echo "[QA START] Existing auth-stack healthy by container-presence preflight; no modifications"
echo "[QA START] Starting ONLY QA workdir with Supabase CLI 2.122.0"
# Supabase CLI output can print database passwords and service-role keys.
# Keep it private on the operator's terminal; do not paste unredacted output.
supabase start --workdir "$DIR" --output-format text
echo "[QA START] Inspect container names (no keys):"
docker ps --format '{{.Names}}' | grep -E 'auth-stack|rlg-pr10-isolated-qa-20261219' || true
echo "[QA START] Stack startup attempted. Archived baseline and eight RLG migrations NOT applied by this script."
