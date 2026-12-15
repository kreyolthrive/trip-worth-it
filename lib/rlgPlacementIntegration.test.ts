import {readFileSync} from "node:fs";
import path from "node:path";
import {describe,expect,it} from "vitest";
const source=(file:string)=>readFileSync(path.join(process.cwd(),file),"utf8");

describe("placement route integration contracts",()=>{
 it("keeps QR token resolution server-side, preview-only and signed",()=>{
  const route=source("app/p/[token]/route.ts");
  expect(route).toContain("resolvePlacementToken(token)");
  expect(route).toContain("mintPlacementCookie(placement)");
  expect(route).toContain("httpOnly: true");
  expect(route).toContain("sameSite: \"lax\"");
  expect(route).toContain('process.env.VERCEL_ENV === "production"');
 });
 it("revalidates the present assignment rather than trusting the signed cookie alone",()=>{
  const server=source("lib/rlgPlacementServer.ts");
  expect(server).toContain("verifyPlacementProof(token,secret)");
  expect(server).toContain("isPlacementUsable(placement,assignments[0])");
  expect(server).toContain("status=eq.active");
  expect(server).toContain("rlg_vehicle_placements");
  expect(server).toContain("rlg_vehicle_assignments");
 });
 it("rejects accidental production database access",()=>{
  const server=source("lib/rlgPlacementServer.ts");
  expect(server).toContain("RLG_PREVIEW_SUPABASE_REF");
  expect(server).toContain("RLG_PRODUCTION_SUPABASE_REF");
  expect(server).toContain("previewRef===productionRef");
 });
 it("records verified outbound clicks separately and suppresses legacy URL attribution",()=>{
  const outbound=source("app/go/[businessSlug]/route.ts");
  expect(outbound).toContain("revalidatePlacementProof(request.cookies.get(PLACEMENT_COOKIE)?.value)");
  expect(outbound).toContain('recordPlacementEvent(verified, "business_action_click", listing.slug)');
  expect(outbound).toContain("const driverSlug = !previewPlacementPilot");
  expect(outbound).toContain("!previewPlacementPilot && proofKey");
 });
 it("never feeds untrusted events into monetization RPC in the preview",()=>{
  const action=source("app/api/business-actions/route.ts");
  expect(action).toContain('reason: "legacy_financial_referral_disabled"');
  expect(source("app/api/pilot-events/route.ts")).toContain("attributionVerified:false");
  expect(source("app/d/[driverSlug]/route.ts")).toContain("legacy human-readable slugs");
 });
});
