#!/usr/bin/env bash
# Negative HTTP integration smoke: deliberately disables all database access.
# Verifies the built app's deny-by-default behavior over local HTTP.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
command -v node >/dev/null || { echo "[LOCAL HTTP] node missing" >&2; exit 2; }
test -f .next/BUILD_ID || { echo "[LOCAL HTTP] Run npm run build first" >&2; exit 2; }

# Require a disposable loopback port, without requiring internet connectivity.
PORT="$(node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{process.stdout.write(String(s.address().port));s.close()})')"
LOG="$(mktemp)"
# A production-mode environment forbids preview QR resolution; empty credentials
# override ambient service-role variables and prevent accidental database access.
RLG_ENVIRONMENT=disabled VERCEL_ENV=production \
SUPABASE_URL= SUPABASE_SERVICE_ROLE_KEY= \
RLG_PREVIEW_SUPABASE_REF= RLG_PRODUCTION_SUPABASE_REF= \
RLG_PLACEMENT_SIGNING_KEY= RLG_PLACEMENT_QA_RUN_ID= \
RLG_INTERNAL_USERNAME= RLG_INTERNAL_PASSWORD= \
PORT="$PORT" HOSTNAME=127.0.0.1 node_modules/.bin/next start -H 127.0.0.1 -p "$PORT" >"$LOG" 2>&1 &
SERVER_PID=$!
cleanup() {
 kill "$SERVER_PID" >/dev/null 2>&1 || true
 wait "$SERVER_PID" >/dev/null 2>&1 || true
 rm -f "$LOG"
}
trap cleanup EXIT INT TERM

BASE="http://127.0.0.1:$PORT"
READY=0
for _ in $(seq 1 50); do
 if node -e 'fetch(process.argv[1]).then(()=>process.exit(0),()=>process.exit(1))' "$BASE/" >/dev/null 2>&1; then
  READY=1
  break
 fi
 if ! kill -0 "$SERVER_PID" 2>/dev/null; then break; fi
 sleep 1
done
if test "$READY" != 1; then
 echo "[LOCAL HTTP] Next server failed to start" >&2
 tail -n 25 "$LOG" >&2
 exit 1
fi

BASE="$BASE" node --input-type=module <<'JS'
const base=process.env.BASE;
const checks=[
  ["/p/not-a-real-qr-token-000000000000000000",404,"unconfigured QA QR fails closed"],
  ["/internal/placements",503,"internal page disabled without credentials"],
  ["/internal/api/placements",503,"operator inventory disabled without credentials"],
  ["/go/__does-not-exist__",404,"unknown business does not redirect"],
];
let failures=0;
for (const [path,code,name] of checks) {
 const res=await fetch(base+path,{redirect:"manual",cache:"no-store"});
 if (res.status!==code) {
  console.error("[LOCAL HTTP] FAIL "+name+": expected "+code+", got "+res.status);
  failures++;
 } else {
  console.log("[LOCAL HTTP] PASS "+name+" (HTTP "+code+")");
 }
 if(path.startsWith("/p/") && res.headers.get("set-cookie")) {
  console.error("[LOCAL HTTP] FAIL denied QR set cookie");
  failures++;
 }
}
if(failures)process.exitCode=1;
else console.log("[LOCAL HTTP] PASS loopback HTTP negative preflight; no QA database or real attribution tested");
JS
