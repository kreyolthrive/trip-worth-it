#!/usr/bin/env bash
# Disposable PostgreSQL 17 + PostgREST + real Next.js HTTP integration.
# Uses only loopback-published ports and synthetic QA data. No cloud Supabase.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
command -v docker >/dev/null || { echo "[E2E] Docker CLI missing" >&2; exit 2; }
command -v node >/dev/null || { echo "[E2E] Node.js missing" >&2; exit 2; }
test -f .next/BUILD_ID || { echo "[E2E] Run npm run build first" >&2; exit 2; }
for file in tests/db/rlg-pr10-local-fixture.sql \
  supabase/migrations/20261215160000_rlg_vehicle_placement_security.sql \
  supabase/migrations/20261215171000_rlg_vehicle_placement_admin_qa.sql \
  tests/http/rlg-local-postgrest-journey.mjs \
  tests/http/rlg-report-clock.mjs \
  tests/http/rlg-report-clock.test.mjs \
  tests/http/rlg-merchant-grant-hash.mjs \
  tests/http/rlg-merchant-grant-hash.test.mjs \
  docs/qa/rlg-publication-latest-review-local-patch.sql \
  tests/db/rlg-pilot-feedback-local-qa.sql \
  tests/db/rlg-pilot-impact-local-qa.sql \
  docs/qa/rlg-discovery-feedback-local-patch.sql \
  docs/qa/rlg-merchant-checkin-local-patch.sql \
  tests/db/rlg-merchant-checkin-readback.sql \
  tests/db/rlg-local-postgrest-readback.sql; do
 test -f "$file" || { echo "[E2E] Missing $file" >&2; exit 2; }
done

# Require an actual local Docker Unix socket; reject remote daemons.
if [[ -n "${DOCKER_HOST:-}" && "${DOCKER_HOST:-}" != unix://* ]]; then
 echo "[E2E] Remote Docker daemon refused" >&2; exit 2
fi
ENDPOINT="$(docker context inspect --format '{{ .Endpoints.docker.Host }}' 2>/dev/null || true)"
if [[ "$ENDPOINT" != unix://* ]]; then
 echo "[E2E] Non-local Docker endpoint refused" >&2; exit 2
fi
docker info >/dev/null 2>&1 || { echo "[E2E] Start Colima or Docker Desktop" >&2; exit 2; }
# Prevent Next.js from auto-loading stored .env credentials into isolated QA.
for dotenv in .env .env.local .env.production .env.production.local; do
 if [[ -e "$dotenv" ]]; then
  echo "[E2E] Refusing Next.js dotenv file $dotenv; use isolated checkout" >&2
  exit 2
 fi
done
if [[ -n "${SUPABASE_URL:-}" || -n "${SUPABASE_SERVICE_ROLE_KEY:-}" ]]; then
 echo "[E2E] Refusing inherited Supabase connection credentials" >&2
 exit 2
fi
# Defensive: refuse inherited production credentials or environments.
if [[ -n "${VERCEL:-}" || "${VERCEL_ENV:-}" || -n "${RLG_PREVIEW_SUPABASE_REF:-}" || -n "${RLG_PRODUCTION_SUPABASE_REF:-}" ]]; then
 echo "[E2E] Refusing inherited hosted environment variables" >&2; exit 2
fi
PG_IMAGE="postgres:17"
PGRST_IMAGE="public.ecr.aws/supabase/postgrest:v16.5"
RUN="rlg-e2e-$(date +%s)-$$"
NET="$RUN-net"; PG="$RUN-db"; API="$RUN-rest"
DB_PASS="local-only-do-not-reuse"
APP_PID=""
TMP="$(mktemp -d)"
cleanup() {
 if [[ -n "$APP_PID" ]]; then kill "$APP_PID" >/dev/null 2>&1 || true; wait "$APP_PID" >/dev/null 2>&1 || true; fi
 docker rm -f "$API" "$PG" >/dev/null 2>&1 || true
 docker network rm "$NET" >/dev/null 2>&1 || true
 rm -rf "$TMP"
 echo "[E2E] Disposable processes, containers and network removed"
}
trap cleanup EXIT INT TERM
get_port() {
 node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{process.stdout.write(String(s.address().port));s.close()})'
}
API_PORT="$(get_port)"
APP_PORT="$(get_port)"
if [[ "$API_PORT" == "$APP_PORT" ]]; then APP_PORT="$(get_port)"; fi
JWT_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(48).toString("hex"))')"
QA_RUN_ID="$(node -e 'process.stdout.write(require("node:crypto").randomUUID())')"
JWT="$(RLG_JWT_SECRET="$JWT_SECRET" node - <<'JS'
const {createHmac}=require("node:crypto");
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const data=b64({alg:"HS256",typ:"JWT"})+"."+b64({role:"service_role",exp:Math.floor(Date.now()/1000)+1800});
process.stdout.write(data+"."+createHmac("sha256",process.env.RLG_JWT_SECRET).update(data).digest("base64url"));
JS
)"
node --test tests/http/rlg-report-clock.test.mjs tests/http/rlg-merchant-grant-hash.test.mjs

echo "[E2E] Starting disposable PostgreSQL 17 + PostgREST on local Docker network"
docker network create "$NET" >/dev/null
docker run --rm -d --name "$PG" --network "$NET" \
 -e POSTGRES_USER=postgres -e "POSTGRES_PASSWORD=$DB_PASS" -e POSTGRES_DB=rlg_pr10_qa \
 "$PG_IMAGE" >/dev/null
ready=0
for _ in $(seq 1 90); do
 if docker logs "$PG" 2>&1 | grep -q 'PostgreSQL init process complete; ready for start up.' && \
   docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc 'select 1' 2>/dev/null | grep -qx '1'; then ready=1;break; fi
 sleep 1
done
if [[ "$ready" != 1 ]]; then echo "[E2E] PostgreSQL startup failed" >&2; docker logs "$PG" 2>&1 | tail -n 35 >&2; exit 1; fi
apply() {
 echo "[E2E] Replay $1"
 docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa < "$1" > "$TMP/migration.log" || { cat "$TMP/migration.log" >&2; exit 1; }
}
apply tests/db/rlg-pr10-local-fixture.sql
apply supabase/migrations/20261215160000_rlg_vehicle_placement_security.sql
apply supabase/migrations/20261215171000_rlg_vehicle_placement_admin_qa.sql
apply docs/qa/rlg-publication-latest-review-local-patch.sql
apply tests/db/rlg-pilot-feedback-local-qa.sql
apply tests/db/rlg-pilot-impact-local-qa.sql
apply docs/qa/rlg-discovery-feedback-local-patch.sql
apply docs/qa/rlg-merchant-checkin-local-patch.sql
MERCHANT_TOKEN="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64url"))')"
DUP_TOKEN="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64url"))')"
REVOKED_TOKEN="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64url"))')"
# Base64url tokens may start with "-" or "_". Pass them on stdin, not as
# Node options. Hash each separately so set -e/pipefail stops before SQL.
merchant_hash(){ printf '%s' "$1" | node tests/http/rlg-merchant-grant-hash.mjs; }
MAIN_HASH="$(merchant_hash "$MERCHANT_TOKEN")"
DUP_HASH="$(merchant_hash "$DUP_TOKEN")"
REVOKED_HASH="$(merchant_hash "$REVOKED_TOKEN")"
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa \
 -v run="$QA_RUN_ID" -v main_hash="$MAIN_HASH" -v dup_hash="$DUP_HASH" -v revoked_hash="$REVOKED_HASH" <<'SQL' > "$TMP/merchant-grants.log"
insert into public.rlg_merchant_checkin_grants_qa(test_run_id,business_slug,week_start,token_hash,expires_at,revoked_at)
select :'run'::uuid,'the-compere-touch',date_trunc('week',statement_timestamp() at time zone 'UTC')::date-7,token_hash,statement_timestamp()+interval '1 day',revoked_at
from (values (:'main_hash',null::timestamptz),(:'dup_hash',null::timestamptz),(:'revoked_hash',statement_timestamp())) x(token_hash,revoked_at);
SQL


# Feedback is a separate QA-only table; anonymous clients and authenticated users cannot access it.
FEEDBACK_GRANTS="$(docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc "
select (select relrowsecurity from pg_class where oid='public.rlg_pilot_feedback'::regclass)
 and has_table_privilege('service_role','public.rlg_pilot_feedback','INSERT')
 and not has_table_privilege('service_role','public.rlg_discovery_feedback_qa','INSERT')
 and (select relkind='v' from pg_class where oid='public.rlg_discovery_feedback_qa'::regclass)
 and not has_table_privilege('service_role','public.rlg_discovery_feedback_qa','UPDATE')
 and not has_table_privilege('service_role','public.rlg_discovery_feedback_qa','DELETE')
 and not has_any_column_privilege('service_role','public.rlg_discovery_feedback_qa','INSERT')
 and not has_any_column_privilege('service_role','public.rlg_discovery_feedback_qa','UPDATE')
 and not has_table_privilege('anon','public.rlg_discovery_feedback_qa','INSERT')
 and not has_table_privilege('authenticated','public.rlg_discovery_feedback_qa','SELECT')
 and not has_table_privilege('anon','public.rlg_discovery_feedback_summary_qa','SELECT');")"
[[ "$FEEDBACK_GRANTS" == "t" ]] || { echo "[E2E] FAIL feedback grants/RLS preflight" >&2; exit 1; }
echo "[E2E] PASS canonical QA feedback grants, read-only projection and RLS preflight"

# Test the actual SQL privilege boundary using only non-computed projection
# columns, so a computed-column error cannot mask a missing write restriction.
if ! docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa <<'SQL' > "$TMP/legacy-denial.log" 2>&1
begin;
set local role service_role;
do $legacy$
begin
  begin
    insert into public.rlg_discovery_feedback_qa(receipt,test_run_id,business_slug)
    values (repeat('a',64),'00000000-0000-4000-8000-000000000001','legacy-qa-probe');
    raise exception 'legacy projection unexpectedly accepted an insert';
  exception when insufficient_privilege then
    if position('rlg_discovery_feedback_qa' in SQLERRM) = 0 then
      raise;
    end if;
  end;
end;
$legacy$;
rollback;
SQL
then
 cat "$TMP/legacy-denial.log" >&2
 exit 1
fi
echo "[E2E] PASS service_role SQL legacy projection insert denied (42501)"

IMPACT_PROBE="$(docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc "
select has_table_privilege('service_role','public.rlg_pilot_impact_qa','SELECT')
 and not has_table_privilege('service_role','public.rlg_pilot_impact_qa','INSERT')
 and not has_table_privilege('service_role','public.rlg_pilot_impact_qa','UPDATE')
 and not has_table_privilege('service_role','public.rlg_pilot_impact_qa','DELETE')
 and not has_table_privilege('anon','public.rlg_pilot_impact_qa','SELECT')
 and not has_table_privilege('authenticated','public.rlg_pilot_impact_qa','SELECT')
 and not has_table_privilege('rlg_qa_auditor','public.rlg_pilot_impact_qa','SELECT')
 and (select count(*)=0 from public.rlg_pilot_impact_qa);
")"
[[ "$IMPACT_PROBE" == "t" ]] || { echo "[E2E] FAIL QA impact view privileges" >&2; exit 1; }
echo "[E2E] PASS QA impact view server-read-only privileges and initial empty snapshot"

# Real SQL grants/RLS probe, not a source-text assertion. This deliberate
# non-login role may read queue metadata but cannot see owner contact data,
# edit applications, or inspect the immutable reviewer audit table.
AUDITOR_PROBE="$(docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc "
set role rlg_qa_auditor;
select
 (select rolcanlogin = false and rolbypassrls = false from pg_roles where rolname = current_user)
 and (select count(*) = 0 from public.business_intake_leads)
 and has_column_privilege(current_user, 'public.business_intake_leads', 'business_name', 'SELECT')
 and not has_column_privilege(current_user, 'public.business_intake_leads', 'owner_name', 'SELECT')
 and not has_column_privilege(current_user, 'public.business_intake_leads', 'email', 'SELECT')
 and not has_column_privilege(current_user, 'public.business_intake_leads', 'phone', 'SELECT')
 and not has_table_privilege(current_user, 'public.business_intake_leads', 'INSERT')
 and not has_table_privilege(current_user, 'public.business_intake_leads', 'UPDATE')
 and not has_table_privilege(current_user, 'public.business_intake_leads', 'DELETE')
 and not has_table_privilege(current_user, 'public.rlg_business_intake_review_audit', 'SELECT');
")"
if [[ "$AUDITOR_PROBE" != "t" ]]; then
 echo "[E2E] FAIL isolated auditor role privilege or RLS proof" >&2
 exit 1
fi
if docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc  "set role rlg_qa_auditor; select owner_name from public.business_intake_leads limit 1;"  > "$TMP/auditor-private-check.log" 2>&1; then
 echo "[E2E] FAIL auditor was able to select applicant owner name" >&2
 exit 1
fi
if docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc  "set role rlg_qa_auditor; update public.business_intake_leads set status='reviewed' where false;"  > "$TMP/auditor-write-check.log" 2>&1; then
 echo "[E2E] FAIL auditor was able to issue application UPDATE" >&2
 exit 1
fi
if docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc  "set role rlg_qa_auditor; select id from public.rlg_business_intake_review_audit limit 1;"  > "$TMP/auditor-audit-check.log" 2>&1; then
 echo "[E2E] FAIL auditor was able to inspect reviewer audit" >&2
 exit 1
fi
echo "[E2E] PASS local auditor role metadata access, private-field denial and no mutation grants"
# The reviewer PATCH includes both the human-readable label and immutable
# reviewer UUID. A column grant omission must fail before we start Next.js.
REVIEW_GRANTS="$(docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc "
select bool_and(has_column_privilege('service_role', 'public.business_intake_leads', col, 'UPDATE'))
from (values ('status'),('reviewed_business_id'),('reviewed_by'),('reviewer_id'),('review_reason')) as c(col);
")"
if [[ "$REVIEW_GRANTS" != "t" ]]; then
 echo "[E2E] FAIL reviewer identity update column grants" >&2
 exit 1
fi
echo "[E2E] PASS scoped reviewer decision column grants"


# Synthetic QA fixtures only. No real drivers, user accounts or merchants.
docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa <<'SQL' > "$TMP/fixtures.log"
insert into public.drivers(id,driver_slug,city,status)
values ('11111111-1111-4111-8111-111111111111','local-qa-driver-a','Miami','active'),
('22222222-2222-4222-8222-222222222222','local-qa-driver-b','Fort Lauderdale','active');
SQL

# Docker exec must attach STDIN (-i) to apply the heredoc. Refuse a false
# integration failure if the synthetic drivers or business were never loaded.
FIXTURE_COUNT="$(docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc "
select
 (select count(*) from public.drivers
  where id in ('11111111-1111-4111-8111-111111111111',
               '22222222-2222-4222-8222-222222222222')
    and status='active')::text || ':' ||
 (select count(*) from public.rlg_businesses
  where slug='the-compere-touch' and is_active=true)::text || ':' ||
 (select count(*) from public.rlg_public_verified_businesses
  where slug='the-compere-touch')::text
")"
if [[ "$FIXTURE_COUNT" != "2:0:0" ]]; then
 echo "[E2E] FAIL synthetic fixtures unavailable (expected 2 active drivers and zero merchant records or publications; observed $FIXTURE_COUNT)" >&2
 cat "$TMP/fixtures.log" >&2
 exit 1
fi
echo "[E2E] PASS empty merchant fixture and active driver preflight"
# The event authority trigger uses SELECT ... FOR SHARE on drivers.
# PostgreSQL requires both SELECT and UPDATE privileges for that row lock.
# Assert only the disposable service_role has sufficient rights.
DRIVER_LOCK_OK="$(docker exec "$PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d rlg_pr10_qa -Atqc "
select has_table_privilege('service_role','public.drivers','SELECT')
   and has_table_privilege('service_role','public.drivers','UPDATE')
   and not has_table_privilege('anon','public.drivers','UPDATE')
   and not has_table_privilege('authenticated','public.drivers','UPDATE')
")"
if [[ "$DRIVER_LOCK_OK" != "t" ]]; then
 echo "[E2E] FAIL driver lock privileges for local QA event trigger" >&2
 exit 1
fi
echo "[E2E] PASS isolated service-role driver row-lock privilege preflight"

# The only port published by Docker is the loopback PostgREST test API.
docker run -d --name "$API" --network "$NET" \
 -p "127.0.0.1:$API_PORT:3000" \
 -e "PGRST_DB_URI=postgres://postgres:$DB_PASS@$PG:5432/rlg_pr10_qa" \
 -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon \
 -e "PGRST_JWT_SECRET=$JWT_SECRET" -e PGRST_SERVER_HOST=0.0.0.0 \
 "$PGRST_IMAGE" >/dev/null
ready=0
for _ in $(seq 1 60); do
 if RLG_API_TEST_PORT="$API_PORT" node -e 'fetch("http://127.0.0.1:"+process.env.RLG_API_TEST_PORT+"/").then(r=>process.exit(r.status<500?0:1),()=>process.exit(1))' >/dev/null 2>&1; then ready=1;break; fi
 sleep 1
done
if [[ "$ready" != 1 ]]; then
 echo "[E2E] PostgREST startup failed; capture container state before cleanup" >&2
 docker inspect --format '[E2E] PostgREST state={{.State.Status}} exit={{.State.ExitCode}} error={{.State.Error}}' "$API" >&2 || true
 docker logs "$API" 2>&1 | tail -n 45 >&2 || true
 exit 1
fi
echo "[E2E] PostgREST responded on loopback"
# Temporary in-memory credentials for local /internal HTTP access only.
INTERNAL_USER="rlg-qa-operator"
INTERNAL_PASS="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(24).toString("hex"))')"
FEEDBACK_DRIVER_KEY="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(48).toString("hex"))')"
OPERATOR_ASSERTION_KEY="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(48).toString("hex"))')"

# Only the Next server receives the ephemeral QA JWT; no keys are committed or printed.
env -u VERCEL -u VERCEL_ENV \
 RLG_ENVIRONMENT=preview RLG_LOCAL_POSTGREST_QA=I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA \
 RLG_LOCAL_APP_ORIGIN="http://127.0.0.1:$APP_PORT" \
 SUPABASE_URL="http://127.0.0.1:$API_PORT" SUPABASE_SERVICE_ROLE_KEY="$JWT" \
 RLG_LOCAL_POSTGREST_KEY="$JWT" RLG_PLACEMENT_QA_RUN_ID="$QA_RUN_ID" \
 RLG_PLACEMENT_SIGNING_KEY="$JWT_SECRET" \
 RLG_PREVIEW_SUPABASE_REF= RLG_PRODUCTION_SUPABASE_REF= \
 RLG_INTERNAL_USERNAME="$INTERNAL_USER" RLG_INTERNAL_PASSWORD="$INTERNAL_PASS" \
 RLG_LOCAL_OPERATOR_ASSERTION_KEY="$OPERATOR_ASSERTION_KEY" \
 RLG_FEEDBACK_QA=DISPOSABLE_LOCAL_ONLY RLG_FEEDBACK_DRIVER_QA_KEY="$FEEDBACK_DRIVER_KEY" \
 node_modules/.bin/next start -H 127.0.0.1 -p "$APP_PORT" > "$TMP/next.log" 2>&1 &
APP_PID=$!
ready=0
for _ in $(seq 1 60); do
 if RLG_NEXT_TEST_PORT="$APP_PORT" node -e 'fetch("http://127.0.0.1:"+process.env.RLG_NEXT_TEST_PORT+"/").then(()=>process.exit(0),()=>process.exit(1))' >/dev/null 2>&1; then ready=1;break; fi
 if ! kill -0 "$APP_PID" 2>/dev/null; then break; fi
 sleep 1
done
if [[ "$ready" != 1 ]]; then echo "[E2E] Next.js startup failed" >&2;tail -n 35 "$TMP/next.log" >&2;exit 1;fi
echo "[E2E] Next.js responded on loopback"
RLG_LOCAL_APP_BASE="http://127.0.0.1:$APP_PORT" \
 RLG_LOCAL_API_BASE="http://127.0.0.1:$API_PORT" \
 RLG_LOCAL_JWT="$JWT" RLG_LOCAL_QA_RUN_ID="$QA_RUN_ID" \
 RLG_LOCAL_INTERNAL_USER="$INTERNAL_USER" RLG_LOCAL_INTERNAL_PASS="$INTERNAL_PASS" \
 RLG_LOCAL_OPERATOR_ASSERTION_KEY="$OPERATOR_ASSERTION_KEY" \
 RLG_FEEDBACK_DRIVER_QA_KEY="$FEEDBACK_DRIVER_KEY" \
 RLG_LOCAL_MERCHANT_TOKEN="$MERCHANT_TOKEN" RLG_LOCAL_MERCHANT_DUP_TOKEN="$DUP_TOKEN" RLG_LOCAL_MERCHANT_REVOKED_TOKEN="$REVOKED_TOKEN" \
 node tests/http/rlg-local-postgrest-journey.mjs || { echo "[E2E] Next server last messages:" >&2; tail -n 25 "$TMP/next.log" >&2; exit 1; }
# A separate direct SQL connection, not the application or PostgREST, verifies
# the actual persisted rows and terminal lifecycle before disposing of the DB.
READBACK="$(docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -v qa_run_id="$QA_RUN_ID" -U postgres -d rlg_pr10_qa -Atq < tests/db/rlg-local-postgrest-readback.sql)"
printf '%s\n' "$READBACK" | sed 's/^/[E2E SQL] /'
EXPECTED_READBACK="$(printf '%s\n' placement_events=PASS assignment_history=PASS revoked_placement=PASS operator_lifecycle_audit=PASS feedback_answers=PASS feedback_denominators=PASS no_public_feedback_access=PASS canonical_feedback=PASS)"
if [[ "$READBACK" != "$EXPECTED_READBACK" ]]; then
 echo "[E2E] FAIL independent PostgreSQL readback" >&2
 exit 1
fi
echo "[E2E] PASS independent PostgreSQL readback (8/8 assertions)"
MERCHANT_READBACK="$(docker exec -i "$PG" psql -X -v ON_ERROR_STOP=1 -v qa_run_id="$QA_RUN_ID" -U postgres -d rlg_pr10_qa -Atq < tests/db/rlg-merchant-checkin-readback.sql)"
printf '%s\n' "$MERCHANT_READBACK" | sed 's/^/[E2E SQL] /'
[[ "$MERCHANT_READBACK" == "$(printf '%s\n' merchant_answers=PASS merchant_permissions=PASS)" ]] || { echo "[E2E] FAIL merchant evidence readback" >&2; exit 1; }
echo "[E2E] PASS merchant evidence readback (2/2 assertions)"
echo "[E2E] PASS disposable local positive-path QR integration"
echo "[E2E] NOT VERIFIED: complete historical Supabase migrations, hosted auth/RLS, SSO HTTPS, real passengers"

