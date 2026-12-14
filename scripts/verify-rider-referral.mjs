#!/usr/bin/env node
/**
 * Explicit opt-in, REAL persistence smoke test.
 * Never invoke automatically in ordinary CI or against an unknown database.
 * Requires an isolated preview deployment and authorized QA-only Supabase credentials.
 * Writes a clearly labeled QA event, checks the persisted row, then removes it.
 */
import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error("Missing required environment variable: " + name);
  return value;
}

const base = new URL(required("RLG_E2E_BASE_URL"));
const db = new URL(required("SUPABASE_URL"));
const key = required("SUPABASE_SERVICE_ROLE_KEY");
const signKey = required("RLG_PROOF_SIGNING_KEY");

if (
  process.env.RLG_E2E_ALLOW_WRITE !== "true" ||
  process.env.RLG_E2E_TARGET !== "preview" ||
  base.protocol !== "https:" ||
  !base.hostname.endsWith(".vercel.app") ||
  signKey.length < 32
) throw new Error("Refusing write: require explicit preview-only QA authorization and signing configuration.");

const driver = "rlg-qa-" + randomUUID().slice(0, 12);
const slug = "the-compere-touch";
const start = Date.now();
const rest = new URL("/rest/v1/pilot_events", db);
const headers = { apikey:key, Authorization:"Bearer " + key, "Content-Type":"application/json" };
let found = null;

function matchesProof(record) {
  const p = record.metadata?.proof;
  if (!p || p.version !== 1 || p.businessSlug !== slug ||
      p.driverSlug !== driver || typeof p.signature !== "string" ||
      !/^[a-f0-9]{64}$/i.test(p.signature)) return false;
  const msg = JSON.stringify([p.version,p.nonce,p.timestamp,p.businessSlug,p.driverSlug,p.destinationOrigin]);
  const mac = createHmac("sha256", signKey).update(msg).digest();
  const actual = Buffer.from(p.signature,"hex");
  return mac.length === actual.length && timingSafeEqual(mac,actual);
}

try {
  const link = new URL("/go/" + slug + "?driver=" + encodeURIComponent(driver), base);
  const outbound = await fetch(link, {redirect:"manual",headers:{"User-Agent":"RLG-QA-referral-persistence/1.0"}});
  if (outbound.status !== 307 || outbound.headers.get("location") !== "https://thecomperetouch.com/") {
    throw new Error("Outbound route did not return approved HTTPS destination. HTTP " + outbound.status);
  }

  // Read the exact test row from real Supabase; do not treat a redirect as proof.
  const query = new URL(rest);
  query.searchParams.set("select","id,business_slug,driver_slug,created_at,metadata");
  query.searchParams.set("driver_slug","eq." + driver);
  query.searchParams.set("business_slug","eq." + slug);
  query.searchParams.set("order","created_at.desc");
  query.searchParams.set("limit","10");
  const response = await fetch(query,{headers:{apikey:key,Authorization:"Bearer "+key},cache:"no-store"});
  if (!response.ok) throw new Error("Supabase readback failed: HTTP " + response.status);
  const rows = await response.json();
  found = rows.find(row=>Date.parse(row.created_at)>=start-60000 && matchesProof(row));
  if (!found) throw new Error("No persisted HMAC-verified QA referral event was found.");
  if (found.metadata.environment !== "preview" || found.metadata.source !== "server_redirect") {
    throw new Error("QA record has unexpected environment or source.");
  }
  console.log(JSON.stringify({status:"PASS",test:"real_preview_referral_write_readback",businessSlug:slug,environment:"preview",signed:true,persisted:true,qaTrafficExcludedFromMerchantProof:true}));
} catch (error) {
  console.error(JSON.stringify({status:"FAIL",test:"real_preview_referral_write_readback",message:error instanceof Error?error.message:"unknown"}));
  process.exitCode=1;
} finally {
  if (found?.id) {
    // QA data is never an actual rider interaction or merchant conversion.
    const url = new URL(rest);
    url.searchParams.set("id","eq."+found.id);
    const deleted = await fetch(url,{method:"DELETE",headers:{...headers,Prefer:"return=minimal"}});
    if (!deleted.ok) {
      console.error("QA event cleanup failed. Locate the test row by driver prefix rlg-qa- and remove it.");
      process.exitCode=1;
    }
  }
}
