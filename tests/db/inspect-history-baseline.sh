#!/usr/bin/env bash
# Read-only migration baseline inventory. Does not run SQL or connect to a DB.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
SNAP="supabase/schema-snapshots/20260819145556_remote_schema.sql"
FIRST="supabase/migrations/20260820180222_rlg_monetization_foundation.sql"
if [[ ! -f "$SNAP" || ! -f "$FIRST" ]]; then
 echo "[BASELINE] Required archived snapshot or first migration missing" >&2
 exit 2
fi
echo "[BASELINE] Read-only snapshot inspection; no database operations"
for table in rlg_businesses drivers business_actions; do
 if ! grep -Fq "CREATE TABLE IF NOT EXISTS \"public\".\"$table\"" "$SNAP"; then
  echo "[BASELINE] FAIL $table absent from snapshot" >&2
  exit 1
 fi
 echo "[BASELINE] Found archived $table definition"
done
for extension in supabase_vault pg_stat_statements; do
 if grep -Fq "CREATE EXTENSION IF NOT EXISTS \"$extension\"" "$SNAP"; then
  echo "[BASELINE] Requires Supabase-managed extension: $extension"
 fi
done
if grep -Fq 'GRANT ALL ON TABLE "public"."rlg_businesses" TO "anon"' "$SNAP"; then
 echo "[BASELINE] SECURITY REVIEW: historical public table grants are broad; never blindly restore to shared/hosted DB"
fi
if grep -Fq 'ALTER PUBLICATION "supabase_realtime"' "$SNAP"; then
 echo "[BASELINE] Requires platform publication: supabase_realtime"
fi
echo "[BASELINE] Archived snapshot is a prerequisite candidate, NOT a verified replayable baseline."
echo "[BASELINE] Next: full isolated Supabase bootstrap and independently reviewed RLS/privilege diff."
