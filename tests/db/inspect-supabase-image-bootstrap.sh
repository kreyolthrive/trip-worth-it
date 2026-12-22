#!/usr/bin/env bash
# Diagnostic read-only inspection of a cached Supabase Postgres image's bootstrap scripts.
# Does not start PostgreSQL, create databases, connect to existing containers, or pull images.
set -euo pipefail
IMAGE="${RLG_HISTORY_IMAGE:-public.ecr.aws/supabase/postgres:17.11.0.006}"
if [[ "$IMAGE" != public.ecr.aws/supabase/postgres:17.* ]]; then
 echo "[BOOTSTRAP] FAIL: expected explicitly reviewed Supabase PostgreSQL 17 image" >&2
 exit 2
fi
command -v docker >/dev/null || exit 2
docker info >/dev/null 2>&1 || { echo "[BOOTSTRAP] FAIL: local Docker unavailable" >&2; exit 2; }
if [[ "${DOCKER_HOST:-}" == tcp://* || "${DOCKER_HOST:-}" == ssh://* ]]; then
 echo "[BOOTSTRAP] FAIL: remote Docker refused" >&2
 exit 2
fi
endpoint="$(docker context inspect --format '{{ .Endpoints.docker.Host }}' 2>/dev/null || true)"
if [[ -n "$endpoint" && "$endpoint" != unix://* ]]; then
 echo "[BOOTSTRAP] FAIL: non-local Docker context" >&2
 exit 2
fi
docker image inspect "$IMAGE" >/dev/null 2>&1 || {
 echo "[BOOTSTRAP] FAIL: image not cached; no pull allowed" >&2; exit 2;
}
echo "[BOOTSTRAP] Image=$IMAGE"
echo "[BOOTSTRAP] Metadata: entrypoint/command (no container creation)"
docker image inspect "$IMAGE" --format 'Entrypoint={{json .Config.Entrypoint}} Cmd={{json .Config.Cmd}}'
echo "[BOOTSTRAP] Inspecting init-script filenames and role references using read-only image filesystem"
docker run --rm --pull never --network none --read-only --cap-drop ALL \
 --entrypoint /bin/sh "$IMAGE" -c '
set -eu
for d in /docker-entrypoint-initdb.d /docker-entrypoint-initdb.d/init-scripts; do
 if [ -d "$d" ]; then
  echo "[BOOTSTRAP] Directory $d"
  ls -la "$d"
 fi
done
for f in /docker-entrypoint-initdb.d/migrate.sh /usr/local/bin/docker-entrypoint.sh; do
 if [ -f "$f" ]; then
  echo "[BOOTSTRAP] File $f: lines referencing bootstrap roles or init"
  grep -nE "supabase_admin|init-scripts|migrate.sh|docker-entrypoint-initdb.d|CREATE ROLE" "$f" || true
 fi
done
echo "[BOOTSTRAP] Migration runner control flow (first 95 lines)"
sed -n "1,95p" /docker-entrypoint-initdb.d/migrate.sh
echo "[BOOTSTRAP] Initial schema role bootstrap (first 135 lines)"
sed -n "1,135p" /docker-entrypoint-initdb.d/init-scripts/00000000000000-initial-schema.sql
echo "[BOOTSTRAP] Image init-scripts README"
cat /docker-entrypoint-initdb.d/init-scripts/README.md
echo "[BOOTSTRAP] Docker entrypoint init-file dispatch (lines 300-365)"
sed -n "300,365p" /usr/local/bin/docker-entrypoint.sh
'
echo "[BOOTSTRAP] PASS diagnostic complete; no existing database inspected or modified"
