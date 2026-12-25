import { beforeEach,afterEach,describe,expect,it,vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("@/lib/rlgPlacementServer",()=>({PLACEMENT_COOKIE:"rlg_verified_placement",revalidatePlacementProof:vi.fn()}));
vi.mock("@/lib/rlgPublicationServer",()=>({getCurrentlyApprovedPilotSlugs:vi.fn()}));
import { revalidatePlacementProof } from "@/lib/rlgPlacementServer";
import { getCurrentlyApprovedPilotSlugs } from "@/lib/rlgPublicationServer";
import { POST } from "./route";
import { createHmac } from "node:crypto";
const base="http://127.0.0.1:3000";
const key="a".repeat(48);
const runId="11111111-2222-4333-8444-555555555555";
const proof="qa-proof";
const payload={businessSlug:"the-compere-touch",novelty:"new",intent:"yes"};
function post(body:unknown=payload,cookie=true,origin=base){
  return POST(new NextRequest(base+"/api/discovery/feedback",{method:"POST",headers:{"content-type":"application/json",origin,...(cookie?{cookie:"rlg_verified_placement="+proof}:{})},body:JSON.stringify(body)}));
}
const receipt=createHmac("sha256",key).update(JSON.stringify(["discovery-feedback-v1",runId,proof,payload.businessSlug])).digest("hex");
const mockFetch=vi.fn<typeof fetch>();
describe("disposable discovery feedback API",()=>{
 beforeEach(()=>{
  vi.stubEnv("RLG_ENVIRONMENT","preview");vi.stubEnv("VERCEL",undefined);vi.stubEnv("VERCEL_ENV",undefined);
  vi.stubEnv("RLG_LOCAL_POSTGREST_QA","I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA");
  vi.stubEnv("RLG_LOCAL_APP_ORIGIN",base);
  vi.stubEnv("SUPABASE_URL","http://127.0.0.1:4000");vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY",key);vi.stubEnv("RLG_LOCAL_POSTGREST_KEY",key);
  vi.stubEnv("RLG_PLACEMENT_SIGNING_KEY",key);vi.stubEnv("RLG_PLACEMENT_QA_RUN_ID",runId);
  vi.mocked(revalidatePlacementProof).mockResolvedValue({placementId:"p",assignmentId:"a",driverId:"d",campaignCode:"qa"});
  vi.mocked(getCurrentlyApprovedPilotSlugs).mockResolvedValue(new Set());
  vi.stubGlobal("fetch",mockFetch);mockFetch.mockReset();mockFetch.mockResolvedValue(Response.json([{receipt}],{status:201}));
 });
 afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();vi.clearAllMocks()});
 it("persists only self-reported answers and a run-scoped receipt after QR revalidation",async()=>{
  const result=await post();expect(result.status).toBe(201);expect(await result.json()).toEqual({ok:true,result:"recorded"});
  expect(revalidatePlacementProof).toHaveBeenCalledWith(proof);
  const [url,init]=mockFetch.mock.calls[0];expect(url).toBe("http://127.0.0.1:4000/rlg_discovery_feedback_qa?on_conflict=receipt");
  expect(JSON.parse(String(init?.body))).toEqual({receipt,test_run_id:runId,business_slug:payload.businessSlug,novelty:"new",intent:"yes"});
 });
 it("does not accept forged identity or extra fields",async()=>{
  expect((await post({...payload,driverId:"fake"})).status).toBe(400);expect(mockFetch).not.toHaveBeenCalled();
 });
 it("denies missing, stale or revoked proofs",async()=>{
  expect((await post(payload,false)).status).toBe(403);
  vi.mocked(revalidatePlacementProof).mockResolvedValue(null);
  expect((await post()).status).toBe(403);expect(mockFetch).not.toHaveBeenCalled();
 });
 it("rejects cross-origin and unapproved candidate requests",async()=>{
  expect((await post(payload,true,"https://evil.example")).status).toBe(403);
  expect((await post({...payload,businessSlug:"foxy-studio"})).status).toBe(404);
  expect(mockFetch).not.toHaveBeenCalled();
 });
 it("returns explicit duplicate outcome without changing the original response",async()=>{
  mockFetch.mockResolvedValue(Response.json([],{status:201}));
  const res=await post({...payload,intent:"no"});expect(res.status).toBe(200);expect(await res.json()).toEqual({ok:true,result:"already_recorded"});
 });
 it("never claims success when storage rejects or returns an unexpected receipt",async()=>{
  mockFetch.mockResolvedValueOnce(new Response(null,{status:500})).mockResolvedValueOnce(Response.json([{receipt:"wrong"}]));
  expect((await post()).status).toBe(503);expect((await post()).status).toBe(503);
 });
 it("fails closed in Vercel, production, non-loopback or wrong local key",async()=>{
  vi.stubEnv("VERCEL_ENV","preview");expect((await post()).status).toBe(404);
  vi.stubEnv("VERCEL_ENV",undefined);vi.stubEnv("RLG_ENVIRONMENT","production");expect((await post()).status).toBe(404);
  vi.stubEnv("RLG_ENVIRONMENT","preview");vi.stubEnv("SUPABASE_URL","https://remote.supabase.co");expect((await post()).status).toBe(404);
  vi.stubEnv("SUPABASE_URL","http://127.0.0.1:4000");vi.stubEnv("RLG_LOCAL_POSTGREST_KEY","wrong");expect((await post()).status).toBe(404);
  vi.stubEnv("RLG_LOCAL_POSTGREST_KEY",key);vi.stubEnv("RLG_LOCAL_APP_ORIGIN","https://evil.example");expect((await post()).status).toBe(404);
  expect(mockFetch).not.toHaveBeenCalled();
 });
});
