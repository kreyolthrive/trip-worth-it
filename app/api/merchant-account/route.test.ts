import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import {NextRequest} from "next/server";
import {GET,POST} from "./route";
import {merchantSessionCookie} from "@/lib/rlgMerchantAccountServer";
const ref="abcdefghijklmnopqrst",prod="zyxwvutsrqponmlkjihg",base="https://"+ref+".supabase.co",origin="https://rlg-account-preview.vercel.app";
const user="11111111-1111-4111-8111-111111111111",business="22222222-2222-4222-8222-222222222222",other="33333333-3333-4333-8333-333333333333",run="44444444-4444-4444-8444-444444444444";
const token="header."+("a".repeat(50))+".signature",pub="sb_publishable_test",service="s".repeat(64);
const member={user_id:user,business_id:business,active:true},approved={id:business,slug:"fixture-merchant",business_name:"Fixture Merchant"};
const auth={id:user,is_anonymous:false,email_confirmed_at:"2026-12-01T00:00:00Z"};
function exact(data:unknown[]){return Response.json(data,{headers:{"Content-Range":data.length?`0-${data.length-1}/${data.length}`:"*/0"}});}
function req(query="",cookie=token){return new NextRequest(origin+"/api/merchant-account"+query,{headers:cookie?{Cookie:merchantSessionCookie+"="+cookie}:{}});}
function post(data:object,from=origin){return new NextRequest(origin+"/api/merchant-account",{method:"POST",headers:{Origin:from,"Content-Type":"application/json"},body:JSON.stringify(data)});}
function mockApi(options:{members?:typeof member[];publication?:typeof approved[];secondMembers?:typeof member[];feedback?:unknown[];weekly?:unknown[]}={}){
 const {members=[member],publication=[approved],feedback=[],weekly=[]}=options;
 const secondMembers=options.secondMembers??members;
 let membershipReads=0;
 return vi.fn(async (input:RequestInfo|URL,init?:RequestInit)=>{
  const url=new URL(String(input)),headers=new Headers(init?.headers);
  if(url.pathname==="/auth/v1/token"){expect(headers.get("apikey")).toBe(pub);return Response.json({access_token:token,refresh_token:"never-return-this",expires_in:3600,token_type:"bearer"});}
  if(url.pathname==="/auth/v1/user"){expect(headers.get("authorization")).toBe("Bearer "+token);return Response.json(auth);}
  if(url.pathname.endsWith("rlg_merchant_account_memberships_preview")){
   expect(headers.get("authorization")).toBe("Bearer "+token);expect(url.searchParams.get("user_id")).toBe("eq."+user);
   return exact(++membershipReads===1?members:secondMembers);
  }
  if(url.pathname.endsWith("rlg_public_verified_businesses")){expect(headers.get("authorization")).toBe("Bearer "+service);expect(url.searchParams.get("id")).toBe("eq."+business);return exact(publication);}
  expect(headers.get("authorization")).toBe("Bearer "+service);expect(url.searchParams.get("business_slug")).toBe("eq."+approved.slug);expect(url.searchParams.get("test_run_id")).toBe("eq."+run);
  return exact(url.pathname.endsWith("rlg_discovery_feedback_qa")?feedback:weekly);
 });
}
describe("merchant account Preview isolation",()=>{
 beforeEach(()=>{for(const [k,v] of Object.entries({RLG_MERCHANT_ACCOUNT:"ISOLATED_PREVIEW_READ_ONLY",VERCEL_ENV:"preview",RLG_ENVIRONMENT:"preview",RLG_PREVIEW_SUPABASE_REF:ref,RLG_PRODUCTION_SUPABASE_REF:prod,SUPABASE_URL:base,RLG_MERCHANT_PREVIEW_ORIGIN:origin,RLG_PREVIEW_PUBLISHABLE_KEY:pub,SUPABASE_SERVICE_ROLE_KEY:service,RLG_MERCHANT_PREVIEW_RUN_ID:run,RLG_LOCAL_POSTGREST_QA:""}))vi.stubEnv(k,v);vi.stubGlobal("fetch",mockApi());});
 afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
 it("disabled in production or wrong project, including when feature flag is set",async()=>{
  vi.stubEnv("VERCEL_ENV","production");expect((await GET(req())).status).toBe(404);
  vi.stubEnv("VERCEL_ENV","preview");vi.stubEnv("RLG_PRODUCTION_SUPABASE_REF",ref);expect((await GET(req())).status).toBe(404);expect(fetch).not.toHaveBeenCalled();
 });
 it("rejects absent session and caller-supplied scope",async()=>{expect((await GET(req("",""))).status).toBe(401);expect((await GET(req("?business="+other))).status).toBe(400);expect(fetch).not.toHaveBeenCalled();});
 it("rejects cross-origin sign-in before auth",async()=>{expect((await POST(post({action:"signin",email:"owner@example.test",password:"test"},"https://evil.invalid"))).status).toBe(403);expect(fetch).not.toHaveBeenCalled();});
 it("authenticates, verifies membership and writes only an HTTPS HttpOnly cookie",async()=>{
  const response=await POST(post({action:"signin",email:"owner@example.test",password:"test"}));
  expect(response.status).toBe(200);expect(await response.json()).toEqual({ok:true});
  const cookie=response.headers.get("set-cookie")??"";expect(cookie).toContain(merchantSessionCookie);expect(cookie).toContain("HttpOnly");expect(cookie).toContain("Secure");expect(cookie).toContain("SameSite=strict");expect(cookie).toContain("Max-Age=900");expect(cookie).not.toContain("never-return-this");
 });
 it("denies valid identity without an approved membership, without reading report evidence",async()=>{
  const f=mockApi({members:[]});vi.stubGlobal("fetch",f);expect((await GET(req())).status).toBe(403);expect(f).toHaveBeenCalledTimes(2);
  expect((await POST(post({action:"signin",email:"owner@example.test",password:"test"}))).headers.get("set-cookie")).toBeNull();
 });
 it("denies forged or another account membership",async()=>{vi.stubGlobal("fetch",mockApi({members:[{...member,user_id:other}]}));expect((await GET(req())).status).toBe(403);});
 it("denies withdrawn business",async()=>{vi.stubGlobal("fetch",mockApi({publication:[]}));expect((await GET(req())).status).toBe(403);});
 it("reads only the account business, preserves null and reports no synthetic row as a real outcome",async()=>{
  vi.stubGlobal("fetch",mockApi({feedback:[{business_slug:approved.slug,created_at:new Date(Date.now()-1000).toISOString(),novelty:"new",intent:"yes"}]}));
  const r=await GET(req());expect(r.status).toBe(200);expect(r.headers.get("cache-control")).toContain("no-store");
  const report=await r.json();expect(report.businessName).toBe("Fixture Merchant");expect(report.entitlements).toEqual({plan:"community",basicSummary:true,detailedAnalytics:false,growthTools:false});expect(report.passenger.newDiscoveries).toBe(1);expect(report.weekly.mentions.answeredWeeks).toBe(0);
  expect(JSON.stringify(report)).not.toContain(user);expect(JSON.stringify(report)).not.toContain(run);
 });
 it("refuses cross-business evidence even if upstream returns it",async()=>{vi.stubGlobal("fetch",mockApi({feedback:[{business_slug:"other-merchant",created_at:new Date().toISOString(),novelty:"new",intent:"yes"}]}));expect((await GET(req())).status).toBe(503);});
 it("rechecks membership after data reads; revocation prevents disclosure",async()=>{vi.stubGlobal("fetch",mockApi({secondMembers:[]}));expect((await GET(req("?format=csv"))).status).toBe(403);});
 it("CSV is explicitly synthetic, excludes identifiers and is private",async()=>{const r=await GET(req("?format=csv"));expect(r.status).toBe(200);expect(r.headers.get("content-type")).toContain("text/csv");expect(r.headers.get("cache-control")).toContain("no-store");const csv=await r.text();expect(csv).toContain("QA ONLY");expect(csv).not.toContain(run);expect(csv).not.toContain(user);expect(csv).not.toContain(token);});
 it("signout clears browser cookie even when provider revocation fails",async()=>{vi.stubGlobal("fetch",vi.fn().mockRejectedValue(Error("offline")));const request=new NextRequest(origin+"/api/merchant-account",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json",Cookie:merchantSessionCookie+"="+token},body:JSON.stringify({action:"signout"})});const r=await POST(request);expect(r.status).toBe(200);expect(r.headers.get("set-cookie")).toContain("Max-Age=0");});
});
