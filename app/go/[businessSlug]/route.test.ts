import {beforeEach,afterEach,describe,expect,it,vi} from "vitest";
import {NextRequest} from "next/server";
vi.mock("@/lib/miamiCatalog",()=>({miamiPublicCatalog:[{slug:"local-cafe",href:"https://merchant.example/visit",category:"food",pilotStatus:"pilot"}]}));
vi.mock("@/lib/rlgProof",()=>({issueOutboundProof:vi.fn()}));
vi.mock("@/lib/rlgPublicationServer",()=>({getCurrentlyApprovedPilotSlugs:vi.fn()}));
vi.mock("@/lib/rlgPlacementServer",()=>({
 PLACEMENT_COOKIE:"rlg_verified_placement",revalidatePlacementProof:vi.fn(),
 recordPlacementEvent:vi.fn()
}));
import {GET} from "./route";
import {revalidatePlacementProof,recordPlacementEvent} from "@/lib/rlgPlacementServer";
import {issueOutboundProof} from "@/lib/rlgProof";
import {getCurrentlyApprovedPilotSlugs} from "@/lib/rlgPublicationServer";
const oldEnv={...process.env};
const placement={placementId:"p",assignmentId:"a",driverId:"d",campaignCode:"qa"};
function get(slug="local-cafe",cookie=true){
 return GET(new NextRequest("https://preview.example/go/"+slug+"?driver=forged-driver",{headers:cookie?{cookie:"rlg_verified_placement=signed-proof"}:{}}),{params:Promise.resolve({businessSlug:slug})});
}
describe("verified business outbound journey",()=>{
 beforeEach(()=>{process.env.RLG_ENVIRONMENT="preview";delete process.env.VERCEL_ENV;
  vi.mocked(revalidatePlacementProof).mockResolvedValue(placement);
  vi.mocked(recordPlacementEvent).mockResolvedValue(undefined);
  vi.mocked(getCurrentlyApprovedPilotSlugs).mockResolvedValue(new Set());
 });
 afterEach(()=>{process.env={...oldEnv};vi.clearAllMocks()});
 it("records a server-verified business action without trusting a forged driver query",async()=>{
  const response=await get();
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe("https://merchant.example/visit");
  expect(recordPlacementEvent).toHaveBeenCalledWith(placement,"business_action_click","local-cafe",expect.stringMatching(/^placement:business_action_click:[a-f0-9]{64}$/));
  expect(issueOutboundProof).not.toHaveBeenCalled();
 });
 it("does not record an unverified click after revoked assignment",async()=>{
  vi.mocked(revalidatePlacementProof).mockResolvedValue(null);
  expect((await get()).status).toBe(307);
  expect(recordPlacementEvent).not.toHaveBeenCalled();
 });
 it("does not record a click from a missing proof cookie",async()=>{
  vi.mocked(revalidatePlacementProof).mockResolvedValue(null);
  expect((await get("local-cafe",false)).status).toBe(307);
  expect(recordPlacementEvent).not.toHaveBeenCalled();
 });
 it("requires fresh approval for a founding-only candidate and retains verified QR attribution",async()=>{
  expect((await get("foxy-studio")).status).toBe(404);
  expect(recordPlacementEvent).not.toHaveBeenCalled();
  vi.mocked(getCurrentlyApprovedPilotSlugs).mockResolvedValue(new Set(["foxy-studio"]));
  const response=await get("foxy-studio");
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe("https://classpass.com/studios/foxy-studio-north-miami");
  expect(recordPlacementEvent).toHaveBeenCalledWith(placement,"business_action_click","foxy-studio",expect.any(String));
  vi.mocked(getCurrentlyApprovedPilotSlugs).mockResolvedValue(new Set());
  expect((await get("foxy-studio")).status).toBe(404);
 });
 it("does not enable founding-only links in production even with approval",async()=>{
  process.env.VERCEL_ENV="production";
  vi.mocked(getCurrentlyApprovedPilotSlugs).mockResolvedValue(new Set(["foxy-studio"]));
  expect((await get("foxy-studio")).status).toBe(404);
  expect(getCurrentlyApprovedPilotSlugs).not.toHaveBeenCalled();
 });
 it("does not redirect unknown businesses",async()=>{
  expect((await get("unknown-place")).status).toBe(404);
  expect(recordPlacementEvent).not.toHaveBeenCalled();
 });
});
