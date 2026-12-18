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
  expect(outbound).toContain("const cookieProof = request.cookies.get(PLACEMENT_COOKIE)?.value;");
  expect(outbound).toContain("cookieProof ? await revalidatePlacementProof(cookieProof) : null");
  expect(outbound).toContain('recordPlacementEvent(verified, "business_action_click", listing.slug, placementEventKey(');
  expect(outbound).toContain("const driverSlug = !previewPlacementPilot");
  expect(outbound).toContain("!previewPlacementPilot && proofKey");
 });
 it("enforces stable deduplicated QA writes",()=>{
  const server=source("lib/rlgPlacementServer.ts");
  expect(server).toContain("on_conflict=idempotency_key");
  expect(server).toContain("resolution=ignore-duplicates");
  expect(server).toContain("Stable idempotency key required");
  expect(server).toContain("is_qa:true");
 });
 it("requires isolated preview and protected operator access for issuance/replacement/revocation",()=>{
  const admin=source("app/internal/api/placements/route.ts");
  const proxy=source("proxy.ts");
  const migration=source("supabase/migrations/20261215171000_rlg_vehicle_placement_admin_qa.sql");
  expect(proxy).toContain('"/internal/:path*"');
  expect(admin).toContain("RLG_PREVIEW_SUPABASE_REF");
  expect(admin).toContain('req.headers.get("origin")');
  expect(admin).toContain("createPlacementToken()");
  expect(migration).toContain("rlg_admin_qa_placement");
  expect(migration).toContain("Operator request replay");
  expect(migration).toContain("Historical assignment is immutable");
  expect(migration).toContain("Placement event evidence is append-only");
 });
 it("locks placement, assignment, and driver while accepting QA events",()=>{
  const sql=source("supabase/migrations/20261215171000_rlg_vehicle_placement_admin_qa.sql");
  expect(sql).toContain("where id=new.placement_id for share");
  expect(sql).toContain("where id=new.assignment_id and placement_id=v_placement.id for share");
  expect(sql).toContain("where id=new.driver_id for share");
  expect(sql).toContain("v_assignment.status<>'active'");
  expect(sql).toContain("v_driver.status<>'active'");
  expect(sql).toContain("Placement event evidence is append-only");
 });
 it("requires preview isolation and authenticated operator boundaries",()=>{
  const api=source("app/internal/api/placements/route.ts");
  const proxy=source("proxy.ts");
  expect(proxy).toContain('"/internal/:path*"');
  expect(api).toContain('process.env.RLG_ENVIRONMENT !== "preview"');
  expect(api).toContain('req.headers.get("origin")');
  expect(api).toContain("RLG_PREVIEW_SUPABASE_REF");
  expect(api).toContain("RLG_PRODUCTION_SUPABASE_REF");
 });
 it("never feeds untrusted events into monetization RPC in the preview",()=>{
  const action=source("app/api/business-actions/route.ts");
  expect(action).toContain('reason: "legacy_financial_referral_disabled"');
  expect(source("app/api/pilot-events/route.ts")).toContain("attributionVerified:false");
  expect(source("app/d/[driverSlug]/route.ts")).toContain("legacy human-readable slugs");
 });
});
