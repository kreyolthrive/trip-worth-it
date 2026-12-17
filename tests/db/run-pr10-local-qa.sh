#!/usr/bin/env bash
# Run ONLY in a disposable local Docker container. Never contacts Supabase.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
for file in tests/db/rlg-pr10-local-fixture.sql \
 supabase/migrations/20261215160000_rlg_vehicle_placement_security.sql \
 supabase/migrations/20261215171000_rlg_vehicle_placement_admin_qa.sql \
 tests/db/rlg-pr10-lifecycle.sql; do
 test -f "$ROOT/$file" || { echo "Missing repository file: $file" >&2; exit 2; }
done
command -v docker >/dev/null || { echo "Docker CLI missing" >&2; exit 2; }
docker info >/dev/null 2>&1 || { echo "Start Colima or Docker Desktop" >&2; exit 2; }
# Refuse remote Docker daemons: QA must remain on this machine.
if [[ "${DOCKER_HOST:-}" == tcp://* || "${DOCKER_HOST:-}" == ssh://* ]]; then
 echo "Refusing remote Docker host for local QA" >&2; exit 2
fi
DOCKER_ENDPOINT="$(docker context inspect --format '{{ .Endpoints.docker.Host }}' 2>/dev/null || true)"
if [[ -n "$DOCKER_ENDPOINT" && "$DOCKER_ENDPOINT" != unix://* ]]; then
 echo "Docker context is not a local Unix socket: $DOCKER_ENDPOINT" >&2; exit 2
fi
NAME="rlg-pr10-local-$(date +%s)-$$"
IMAGE="postgres:17"
if test -n "${RLG_LOCAL_PG_IMAGE:-}"; then IMAGE="$RLG_LOCAL_PG_IMAGE"; fi
printf '[QA] Creating disposable %s (%s) without network or published ports\n' "$NAME" "$IMAGE"
docker run -d --rm --name "$NAME" --network none \
 -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=local-only-do-not-reuse \
 -e POSTGRES_DB=rlg_pr10_qa "$IMAGE" >/dev/null
cleanup() {
 docker rm -f "$NAME" >/dev/null 2>&1 || true
 echo "[QA] Disposable container removed: $NAME"
}
trap cleanup EXIT
# The official postgres image starts an initialization-only postmaster,
# shuts it down, then starts the final server. pg_isready alone can report
# success against the temporary server immediately before it shuts down.
# Observe the final startup message and then prove SQL is available.
ready=0
for _ in $(seq 1 90); do
 if docker logs "$NAME" 2>&1 | grep -q 'PostgreSQL init process complete; ready for start up.' &&
    docker exec "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc 'select 1' 2>/dev/null | grep -qx 1; then
   ready=1; break
 fi
 sleep 1
done
if test "$ready" != 1; then
 echo "PostgreSQL final server startup failed" >&2
 docker logs "$NAME" 2>&1 | tail -n 45 >&2
 exit 1
fi
echo "[QA] Final PostgreSQL server accepted a SQL query"
psql_file() {
 echo "[QA] Applying $1"
 docker exec -i "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa < "$ROOT/$1"
}
psql_sql() {
 docker exec "$NAME" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc "$1"
}
psql_file tests/db/rlg-pr10-local-fixture.sql
psql_file supabase/migrations/20261215160000_rlg_vehicle_placement_security.sql
psql_file supabase/migrations/20261215171000_rlg_vehicle_placement_admin_qa.sql
psql_file tests/db/rlg-pr10-lifecycle.sql
echo "[QA] PASS sequential migration + lifecycle assertions"
psql_sql "insert into public.drivers(id,driver_slug,status)
 values('11111111-1111-4111-8111-111111111111','qa-a','active'),
 ('22222222-2222-4222-8222-222222222222','qa-b','active')"
HASH="$(printf 'd%.0s' {1..64})"
issue() {
 psql_sql "select public.rlg_admin_qa_placement(
 '$1','issue',null,'$2','$HASH','miami_qa',
 'concurrent-test-only','qa-operator','QA-CONCURRENT-ISSUE')"
}
LOG1="$(mktemp)"; LOG2="$(mktemp)"
trap 'rm -f "$LOG1" "$LOG2"; cleanup' EXIT
issue "aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaaa" \
 "11111111-1111-4111-8111-111111111111" > "$LOG1" 2>&1 & P1=$!
issue "aaaaaaa2-aaaa-4aaa-8aaa-aaaaaaaaaaaa" \
 "22222222-2222-4222-8222-222222222222" > "$LOG2" 2>&1 & P2=$!
ok1=0;ok2=0
wait "$P1" && ok1=1 || true
wait "$P2" && ok2=1 || true
count="$(psql_sql "select count(*) from public.rlg_vehicle_placements where token_hash='$HASH'")"
if test "$((ok1+ok2))" -ne 1 || test "$count" != 1; then
 echo "[QA] FAIL duplicate token issue" >&2; cat "$LOG1" "$LOG2" >&2; exit 1
fi
echo "[QA] PASS: concurrent duplicate token issue yields one row"
PLACEMENT="$(psql_sql "select id from public.rlg_vehicle_placements where token_hash='$HASH'")"
replace() {
 psql_sql "select public.rlg_admin_qa_placement(
 'bbbbbbb1-bbbb-4bbb-8bbb-bbbbbbbbbbbb','replace','$PLACEMENT',
 '22222222-2222-4222-8222-222222222222',null,null,
 'qa-reassigned-vehicle','qa-operator','QA-CONCURRENT-REPLACE')"
}
revoke() {
 psql_sql "select public.rlg_admin_qa_placement(
 'bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbbb','revoke',
 '$PLACEMENT',null,null,null,null,'qa-operator','QA-CONCURRENT-REVOKE')"
}
replace > "$LOG1" 2>&1 & P1=$!
revoke > "$LOG2" 2>&1 & P2=$!
wait "$P1" || true
revoke_ok=0
wait "$P2" && revoke_ok=1 || true
state="$(psql_sql "select status from public.rlg_vehicle_placements where id='$PLACEMENT'")"
active="$(psql_sql "select count(*) from public.rlg_vehicle_assignments where placement_id='$PLACEMENT' and status='active'")"
if test "$revoke_ok" -ne 1 || test "$state" != revoked || test "$active" != 0; then
 echo "[QA] FAIL concurrent replace/revoke" >&2; cat "$LOG1" "$LOG2" >&2; exit 1
fi
echo "[QA] PASS: concurrent replace/revoke yields zero active assignments"
echo "[QA] PASS: minimal local PostgreSQL fixture complete"
echo "[QA] NOT VERIFIED: full historical migration chain, hosted RLS/Auth, PostgREST, HTTP E2E"
