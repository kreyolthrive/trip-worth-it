#!/usr/bin/env node
/**
 * RLG preview-only real HTTP QR smoke test.
 *
 * Reads the one-time raw QA token from RLG_QA_TOKEN (never prints it).
 * Does not mutate Supabase directly. It triggers server-side QA scan/click
 * endpoints, so run only after isolated preview DB & dedicated QA run confirmed.
 *
 * Required: RLG_QA_BASE_URL, RLG_QA_TOKEN, RLG_QA_BUSINESS_SLUG,
 * RLG_QA_PREVIEW_DB_VERIFIED=yes, RLG_QA_OPERATOR_APPROVED=yes
 */
import assert from "node:assert/strict";

const baseInput = process.env.RLG_QA_BASE_URL;
const token = process.env.RLG_QA_TOKEN;
const slug = process.env.RLG_QA_BUSINESS_SLUG;
const approved = process.env.RLG_QA_OPERATOR_APPROVED === "yes";
const dbVerified = process.env.RLG_QA_PREVIEW_DB_VERIFIED === "yes";

function fail(message) { console.error("[HTTP QA] STOP: " + message); process.exit(2); }
if (!approved || !dbVerified) fail("Written operator approval and an independently verified isolated DB are required.");
if (!baseInput || !token || !slug) fail("Missing base URL, QA token or known business slug.");
if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug)) fail("Invalid business slug.");
let base;
try { base = new URL(baseInput); } catch { fail("Invalid base URL."); }
const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
if (base.protocol !== "https:" && !(loopback && base.protocol === "http:")) fail("HTTPS required for remote test.");
if (base.username || base.password || base.search || base.hash || base.pathname !== "/") fail("Use an origin URL only.");
const hostname = base.hostname.toLowerCase();
if (hostname === "riderlocalguide.com" || hostname === "www.riderlocalguide.com" ||
    hostname === "trip-worth-it.vercel.app" || hostname === "trip-worth-it-wagner-desirs-projects.vercel.app" ||
    hostname.includes("git-main")) fail("Refusing known production/default-branch hostname.");
if (token.length < 20 || token.length > 256 || !/^[A-Za-z0-9_-]+$/.test(token)) fail("Invalid token shape.");
const path = (p) => new URL(p, base);
async function get(p, cookie) {
 const res = await fetch(path(p), {redirect:"manual",headers:cookie?{Cookie:cookie}:{},cache:"no-store"});
 return res;
}
const assertCode = (response,expected,step) => {
 if (response.status !== expected) fail(step + " expected HTTP " + expected + ", got " + response.status + (response.status===401||response.status===403?" (deployment protection or authorization likely blocked access)":""));
 console.log("[HTTP QA] PASS " + step + " HTTP " + expected);
};
const location = (res) => {
 const value=res.headers.get("location");
 if (!value) fail("Expected redirect Location header.");
 return new URL(value,base);
};
try {
 const missing=await get("/p/invalid-token-qa-000000000000000000000000000000");
 assertCode(missing,404,"invalid QR denied");
 const unknown=await get("/go/__missing-qa-business__");
 assertCode(unknown,404,"unknown business denied");

 const entry=await get("/p/"+encodeURIComponent(token));
 assertCode(entry,303,"approved QR entry");
 const to=location(entry);
 assert.equal(to.origin,base.origin);
 assert.equal(to.pathname,"/miami");
 const setCookie=entry.headers.get("set-cookie")||"";
 if (!setCookie.includes("rlg_verified_placement=") ||
     !/httponly/i.test(setCookie) || !/secure/i.test(setCookie) || !/samesite=lax/i.test(setCookie))
    fail("QR response did not set the signed secure HttpOnly placement cookie.");
 const cookie=(setCookie.split(";")[0]||"").trim();
 console.log("[HTTP QA] PASS signed HttpOnly placement cookie and same-origin guide redirect");
 const next=await get("/go/"+encodeURIComponent(slug)+"?driver=forged-legacy-driver&url=https%3A%2F%2Fevil.invalid",cookie);
 assertCode(next,307,"verified business outbound click");
 const dest=location(next);
 if (dest.protocol!=="https:" || dest.hostname==="evil.invalid" || dest.origin===base.origin)
    fail("Outbound redirect invalid or controlled by forged destination.");
 console.log("[HTTP QA] PASS catalog-controlled HTTPS outbound redirect (not merchant arrival or paid lead)");
 console.log("[HTTP QA] HTTP steps passed. NEXT: independently inspect QA event records, idempotency and revocation in isolated DB.");
} catch (e) {
 console.error("[HTTP QA] FAIL: "+(e instanceof Error?e.message:String(e)));
 process.exitCode=1;
}
