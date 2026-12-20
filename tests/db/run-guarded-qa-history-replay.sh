#!/usr/bin/env bash
# RLG archived history replay. --check is read-only; --apply is explicitly gated.
set -euo pipefail
MODE="$(printf '%s' "$*" | tr -d ' ')"
if [[ -z "$MODE" ]]; then MODE="--check"; fi
[[ "$MODE" == "--check" || "$MODE" == "--apply" ]] || { echo "Usage: $0 [--check|--apply]" >&2; exit 2; }
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
PROJECT="rlg-pr10-isolated-qa-20261219"
DB="supabase_db_rlg-pr10-isolated-qa-20261219"
CFG="$HOME/$PROJECT/supabase/config.toml"
SNAP="supabase/schema-snapshots/20260819145556_remote_schema.sql"
MIG="supabase/migrations"
for bin in docker python3; do command -v "$bin" >/dev/null || { echo "[HISTORY] Missing $bin" >&2; exit 2; }; done
docker info >/dev/null 2>&1 || { echo "[HISTORY] Local Docker unavailable" >&2; exit 2; }
[[ -f "$CFG" && ! -L "$CFG" && ! -L "$HOME/$PROJECT" ]] || { echo "[HISTORY] QA config missing or symlinked" >&2; exit 2; }
grep -Fxq "project_id = \"$PROJECT\"" "$CFG" || { echo "[HISTORY] Wrong QA identity" >&2; exit 2; }
[[ -f "$SNAP" && ! -L "$SNAP" && -d "$MIG" ]] || { echo "[HISTORY] Archive or migrations missing" >&2; exit 2; }
if env | grep -Eq '^(SUPABASE_DB_URL|SUPABASE_ACCESS_TOKEN|VERCEL_ENV|VERCEL)='; then
 echo "[HISTORY] Refusing cloud environment" >&2; exit 2
fi
ENDPOINT="$(docker context inspect --format '{{ .Endpoints.docker.Host }}' 2>/dev/null || true)"
[[ "$ENDPOINT" == unix://* ]] || { echo "[HISTORY] Nonlocal Docker endpoint" >&2; exit 2; }
docker ps --format '{{.Names}}' | grep -Fxq "$DB" || { echo "[HISTORY] Exact QA DB not running" >&2; exit 2; }
for name in supabase_rest_auth-stack supabase_inbucket_auth-stack supabase_auth_auth-stack supabase_kong_auth-stack supabase_db_auth-stack; do
 docker ps --format '{{.Names}}' | grep -Fxq "$name" || { echo "[HISTORY] Original auth-stack changed" >&2; exit 2; }
done
echo "[HISTORY] Correct QA DB and original auth-stack independently confirmed"

# Apply MUST refuse the current 0.0.0.0/:: host mapping, even if host firewall may exist.
MAPPING="$(docker inspect --format '{{json (index .NetworkSettings.Ports "5432/tcp")}}' "$DB")"
SAFETY="$(python3 -c 'import json,sys
p=json.loads(sys.argv[1])
if not isinstance(p,list) or not p: print("UNMAPPED")
elif any(i.get("HostPort")!="55422" for i in p): print("WRONG_PORT")
elif all(i.get("HostIp") in ("127.0.0.1","::1") for i in p): print("LOOPBACK")
else: print("PUBLIC_BIND")' "$MAPPING")"
echo "[HISTORY] Network binding: $SAFETY"
[[ "$SAFETY" == PUBLIC_BIND || "$SAFETY" == LOOPBACK ]] || { echo "[HISTORY] Unexpected published port" >&2; exit 2; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
find "$MIG" -maxdepth 1 -type f -name '*.sql' -print | LC_ALL=C sort > "$TMP/migrations"
COUNT="$(wc -l < "$TMP/migrations" | tr -d ' ')"
[[ "$COUNT" == 8 ]] || { echo "[HISTORY] Expected exactly eight migrations, got $COUNT" >&2; exit 2; }
while IFS= read -r file; do
 name="$(basename "$file")"
 [[ "$name" =~ ^[0-9]{14}_[A-Za-z0-9_-]+\.sql$ && ! -L "$file" ]] || { echo "[HISTORY] Invalid migration path" >&2; exit 2; }
done < "$TMP/migrations"
[[ -z "$(awk -F/ '{print $NF}' "$TMP/migrations" | cut -c1-14 | uniq -d)" ]] || { echo "[HISTORY] Duplicate timestamps" >&2; exit 2; }

# Query only the explicit, running QA DB (not original auth-stack).
PREFLIGHT="$(docker exec "$DB" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -Atqc "
select 'database:' || current_database();
select 'user_tables:' || count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind in ('r','p')
and c.relname <> 'spatial_ref_sys'
and not exists (select 1 from pg_depend d where d.objid=c.oid and d.deptype='e');
select 'migration_history_table:' ||
  case when to_regclass('supabase_migrations.schema_migrations') is null
    then 'absent' else 'present' end;
select 'platform_roles:' ||
   ((to_regrole('anon') is not null) and (to_regrole('authenticated') is not null)
   and (to_regrole('service_role') is not null) and (to_regrole('supabase_admin') is not null))::text;
select 'platform_schemas:' ||
   ((to_regnamespace('auth') is not null) and (to_regnamespace('storage') is not null)
   and (to_regnamespace('extensions') is not null) and (to_regnamespace('vault') is not null))::text;
" 2>&1)" || { echo "[HISTORY] Could not verify QA DB emptiness" >&2; printf '%s\n' "$PREFLIGHT" | tail -n 8 >&2; exit 2; }
printf '%s\n' "$PREFLIGHT"
# A freshly bootstrapped database-only CLI instance can lack the optional
# supabase_migrations metadata table. Its absence means no CLI-tracked history
# exists; if present, require that all history is empty before any write.
if grep -Fxq 'migration_history_table:present' <<< "$PREFLIGHT"; then
 MIGRATION_COUNT="$(docker exec "$DB" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -Atqc "select count(*) from supabase_migrations.schema_migrations" 2>&1)" || {
  echo "[HISTORY] Cannot inspect existing migration history; refuse replay" >&2
  exit 2
 }
 echo "[HISTORY] Existing CLI migration history rows: $MIGRATION_COUNT"
 [[ "$MIGRATION_COUNT" == 0 ]] || { echo "[HISTORY] Nonempty migration history, refuse replay" >&2; exit 2; }
elif grep -Fxq 'migration_history_table:absent' <<< "$PREFLIGHT"; then
 echo "[HISTORY] Supabase CLI migration metadata table absent; no recorded migrations"
else
 echo "[HISTORY] Unexpected migration history state; refuse replay" >&2
 exit 2
fi
for required in 'database:postgres' 'user_tables:0' 'platform_roles:true' 'platform_schemas:true'; do
 grep -Fxq "$required" <<< "$PREFLIGHT" || { echo "[HISTORY] FAIL: expected $required; no SQL applied" >&2; exit 2; }
done
echo "[HISTORY] PASS preflight: original archive, eight migration files, empty isolated public schema"
if [[ "$MODE" == "--check" ]]; then
 if [[ "$SAFETY" == PUBLIC_BIND ]]; then
  echo "[HISTORY] APPLY BLOCKED: QA port 55422 is published beyond loopback"
 fi
 echo "[HISTORY] READ-ONLY COMPLETE. No SQL applied."
 exit 0
fi
[[ "$SAFETY" == LOOPBACK ]] || { echo "[HISTORY] REPLAY DENIED: isolate QA port to loopback first" >&2; exit 3; }
[[ "${RLG_QA_REPLAY_CONFIRM:-}" == ONLY_rlg-pr10-isolated-qa-20261219 ]] || {
 echo "[HISTORY] Set explicit RLG_QA_REPLAY_CONFIRM before applying" >&2; exit 3
}
# This path intentionally is not enabled while DB is wildcard-bound.
# psql ON_ERROR_STOP is fail closed; if a statement fails the QA DB may be partially modified.
if ! docker exec -i "$DB" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < "$SNAP" > "$TMP/sql.log" 2>&1; then
 echo "[HISTORY] STOP: archive failed, QA DB may be partially modified" >&2; tail -n 15 "$TMP/sql.log" >&2; exit 1
fi
echo "[HISTORY] PASS archived schema"
APPLIED=0
while IFS= read -r file; do
 if ! docker exec -i "$DB" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres < "$file" > "$TMP/sql.log" 2>&1; then
  echo "[HISTORY] STOP: migration $((APPLIED+1)) failed: $(basename "$file")" >&2
  tail -n 15 "$TMP/sql.log" >&2
  echo "[HISTORY] Do not retry on partially modified QA database" >&2
  exit 1
 fi
 APPLIED=$((APPLIED+1))
 echo "[HISTORY] PASS $APPLIED/8 $(basename "$file")"
done < "$TMP/migrations"
echo "[HISTORY] PASS archived snapshot and all eight migrations; RLS/API/CI still require review"
