#!/usr/bin/env bash
# QA only: test real Next.js /internal route over local loopback HTTP.
# Does not connect to Docker, Supabase or hosted services. No mutations.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"
command -v node >/dev/null || { echo "[QA] Node.js is required" >&2; exit 2; }
test -f .next/BUILD_ID || { echo "[QA] Run npm run build first" >&2; exit 2; }

# Next.js automatically loads local .env files even if the shell is clean.
# Refuse any dotenv file so this smoke test cannot access hosted credentials.
for dotenv in .env .env.local .env.production .env.production.local; do
  if [[ -e "$dotenv" ]]; then
    echo "[QA] Refusing local Next.js dotenv file: $dotenv (run from an isolated QA checkout)" >&2
    exit 2
  fi
done

# Refuse inherited environments and hosted Supabase config.
if [[ -n "${VERCEL:-}" || -n "${VERCEL_ENV:-}" || -n "${SUPABASE_URL:-}" || -n "${SUPABASE_SERVICE_ROLE_KEY:-}" || -n "${RLG_PREVIEW_SUPABASE_REF:-}" || -n "${RLG_PRODUCTION_SUPABASE_REF:-}" ]]; then
  echo "[QA] Refusing inherited hosted environment configuration" >&2
  exit 2
fi

TMP="$(mktemp -d)"
APP_PID=""
cleanup() {
  if [[ -n "$APP_PID" ]]; then kill "$APP_PID" >/dev/null 2>&1 || true; wait "$APP_PID" >/dev/null 2>&1 || true; fi
  rm -rf "$TMP"
}
trap cleanup EXIT INT TERM

PORT="$(node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{process.stdout.write(String(s.address().port));s.close()})')"
USER_ID="rlg-local-qa"
PASS="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(24).toString("hex"))')"

# Use clean, deliberately incomplete preview configuration. Authorized users
# must see a safe unavailable report rather than any hosted or fake QA events.
env -u VERCEL -u VERCEL_ENV -u SUPABASE_URL -u SUPABASE_SERVICE_ROLE_KEY \
 -u RLG_PREVIEW_SUPABASE_REF -u RLG_PRODUCTION_SUPABASE_REF \
 RLG_ENVIRONMENT=preview RLG_INTERNAL_USERNAME="$USER_ID" RLG_INTERNAL_PASSWORD="$PASS" \
 node_modules/.bin/next start -H 127.0.0.1 -p "$PORT" > "$TMP/server.log" 2>&1 &
APP_PID=$!

ready=0
for _ in $(seq 1 40); do
  if RLG_QA_PORT="$PORT" node -e 'fetch("http://127.0.0.1:"+process.env.RLG_QA_PORT+"/").then(()=>process.exit(0),()=>process.exit(1))' >/dev/null 2>&1; then ready=1; break; fi
  if ! kill -0 "$APP_PID" 2>/dev/null; then break; fi
  sleep 1
done
if [[ "$ready" != 1 ]]; then
  echo "[QA] Next.js failed to start on loopback" >&2
  tail -n 25 "$TMP/server.log" >&2
  exit 1
fi

RLG_QA_PORT="$PORT" RLG_QA_USER="$USER_ID" RLG_QA_PASS="$PASS" node --input-type=module <<'JS'
import assert from "node:assert/strict";

const url = "http://127.0.0.1:" + process.env.RLG_QA_PORT + "/internal/qa-placement-evidence";
const request = async (credentials) =>
  fetch(url, {
    redirect: "manual",
    headers: credentials ? { Authorization: "Basic " + Buffer.from(credentials).toString("base64") } : {},
    signal: AbortSignal.timeout(5000),
  });

const noAuth = await request();
assert.equal(noAuth.status, 401, "Missing operator credentials must be rejected");
assert.match(noAuth.headers.get("www-authenticate") ?? "", /Basic/i);
assert.equal(noAuth.headers.get("cache-control"), "no-store");
console.log("[QA] PASS anonymous internal report access denied: 401");

const wrong = await request(process.env.RLG_QA_USER + ":incorrect");
assert.equal(wrong.status, 401, "Wrong operator password must be rejected");
console.log("[QA] PASS wrong credentials denied: 401");

const allowed = await request(process.env.RLG_QA_USER + ":" + process.env.RLG_QA_PASS);
assert.equal(allowed.status, 200, "Correct operator credentials must reach report");
const body = await allowed.text();
assert.ok(body.includes("Server-recorded QR placement evidence"), "Expected report heading");
assert.ok(body.includes("Isolated preview configuration is missing."), "Expected safe unavailable message");
assert.ok(body.includes("Not approved for merchant or driver reporting"), "Expected QA disclaimer");
assert.ok(!body.includes(process.env.RLG_QA_PASS), "Operator secret must not appear in report");
console.log("[QA] PASS authorized report safely unavailable without isolated preview DB");
console.log("[QA] PASS no credentials printed, no hosted data accessed");

// Public merchant intake HTTP rejection checks, without configuring a database.
const intakeUrl = "http://127.0.0.1:" + process.env.RLG_QA_PORT + "/api/business-intake";
const good = {
  businessName: "Synthetic QA Bakery", ownerName: "Test Operator",
  email: "qa@example.test", category: "Food & Restaurants",
  description: "Synthetic non-public test listing", preferredCta: "Visit Website",
  consent: true,
};
const intake = async (payload, contentType = "application/json") =>
  fetch(intakeUrl, {
    method: "POST",
    headers: { "Content-Type": contentType },
    body: typeof payload === "string" ? payload : JSON.stringify(payload),
    signal: AbortSignal.timeout(5000),
  });

const invalidJson = await intake("{bad-json");
assert.equal(invalidJson.status, 400, "Invalid JSON must be rejected");
console.log("[QA] PASS malformed merchant JSON rejected: 400");

const wrongType = await intake(JSON.stringify(good), "text/plain");
assert.equal(wrongType.status, 415, "Non-JSON submissions must be rejected");
console.log("[QA] PASS unsupported merchant content type rejected: 415");

const tooLarge = await intake({ ...good, notes: "z".repeat(20000) });
assert.equal(tooLarge.status, 413, "Oversized merchant payload must be rejected");
console.log("[QA] PASS oversized merchant submission rejected: 413");

const unsafeLink = await intake({ ...good, website: "javascript:alert(1)" });
assert.equal(unsafeLink.status, 400, "Unsafe merchant link must be rejected");
console.log("[QA] PASS unsafe merchant link rejected: 400");

const noConsent = await intake({ ...good, consent: false });
assert.equal(noConsent.status, 400, "Consent is required for application");
console.log("[QA] PASS missing merchant consent rejected: 400");

const validNoStorage = await intake(good);
assert.equal(validNoStorage.status, 503, "Valid intake must fail safely when storage is not configured");
const unavailable = await validNoStorage.text();
assert.ok(!unavailable.includes(good.email), "Public error must not expose submitted email");
console.log("[QA] PASS valid synthetic intake fails safely without DB: 503");
JS

echo "[QA] PASS real loopback Next.js HTTP access smoke test"
echo "[QA] NOT TESTED: real database fetch, hosted HTTPS/SSO/RLS or driver/passenger production readiness"
