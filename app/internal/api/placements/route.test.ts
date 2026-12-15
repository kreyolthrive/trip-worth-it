import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("@/lib/rlgPlacement",()=>({createPlacementToken:vi.fn(()=>({token:"T".repeat(43),tokenHash:"a".repeat(64)}))}));
import { GET, POST } from "./route";
import {createPlacementToken} from "@/lib/rlgPlacement";
const oldEnv={...process.env};
const sample={action:"issue",requestKey:"6d50d704-8bb7-4b8b-9a89-d44f885549cb",
 driverId:"a7f323a2-2571-4692-8825-a3f3c60b02a9",campaignCode:"miami_qa",
 vehicleReference:"test-car-only",approvalReference:"QA-123"};
function request(origin="https://preview.example"){
 return new NextRequest("https://preview.example/internal/api/placements",{
  method:"POST",headers:{"content-type":"application/json",origin},
  body:JSON.stringify(sample)});
}
describe("QA placement operator route protection",()=>{
 beforeEach(()=>{
  process.env.RLG_ENVIRONMENT="preview";
  process.env.RLG_INTERNAL_USERNAME="qa-operator";
  process.env.RLG_PREVIEW_SUPABASE_REF="abcdefghijklmnopqrst";
  process.env.RLG_PRODUCTION_SUPABASE_REF="rodtivwdexjxkdgjgpbl";
  process.env.SUPABASE_URL="https://abcdefghijklmnopqrst.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY="test-not-real-service-role";
  delete process.env.VERCEL_ENV;
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({placementId:"p",assignmentId:"a",status:"issue"}),{status:200})));
 });
 afterEach(()=>{process.env={...oldEnv};vi.unstubAllGlobals();vi.clearAllMocks()});
 it("denies all operator writes when production-hosted",async()=>{
  process.env.VERCEL_ENV="production";
  expect((await POST(request())).status).toBe(503);
  expect(fetch).not.toHaveBeenCalled();
  expect(createPlacementToken).not.toHaveBeenCalled();
 });
 it("denies using the existing Rider Local Guide main database as preview",async()=>{
  process.env.RLG_PREVIEW_SUPABASE_REF="rodtivwdexjxkdgjgpbl";
  process.env.RLG_PRODUCTION_SUPABASE_REF="anotherprojectrefabc";
  process.env.SUPABASE_URL="https://rodtivwdexjxkdgjgpbl.supabase.co";
  expect((await POST(request())).status).toBe(503);
  expect(fetch).not.toHaveBeenCalled();
 });
 it("rejects forged cross-origin operator writes",async()=>{
  expect((await POST(request("https://attacker.invalid"))).status).toBe(403);
  expect(createPlacementToken).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
 });
 it("only creates an opaque QR token for a valid QA issue command",async()=>{
  const response=await POST(request());
  expect(response.status).toBe(200);
  expect(createPlacementToken).toHaveBeenCalledOnce();
  const body=await response.json();
  expect(body.qaUrl).toBe("https://preview.example/p/"+"T".repeat(43));
  const called=vi.mocked(fetch).mock.calls[0];
  const sent=JSON.parse(String(called[1]?.body));
  expect(sent.p_token_hash).toBe("a".repeat(64));
  expect(sent).not.toHaveProperty("token");
  expect(sent.p_actor).toBe("qa-operator");
 });
 it("refuses inventory reads outside isolated preview",async()=>{
  process.env.VERCEL_ENV="production";
  const response=await GET(new NextRequest("https://preview.example/internal/api/placements"));
  expect(response.status).toBe(503);
  expect(fetch).not.toHaveBeenCalled();
 });
});
