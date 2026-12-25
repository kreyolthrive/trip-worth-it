import {beforeEach,afterEach,describe,expect,it,vi} from "vitest";
import {NextRequest} from "next/server";
vi.mock("@/lib/rlgPlacementServer",()=>({
 PLACEMENT_COOKIE:"rlg_verified_placement",
 resolvePlacementToken:vi.fn(),mintPlacementCookie:vi.fn(),
 recordPlacementEvent:vi.fn(),
}));
import {GET} from "./route";
import {resolvePlacementToken,mintPlacementCookie,recordPlacementEvent} from "@/lib/rlgPlacementServer";
const token="A".repeat(43);
const placement={placementId:"p",assignmentId:"6d50d704-8bb7-4b8b-9a89-d44f885549cb",driverId:"d",campaignCode:"qa"};
const get=()=>GET(new NextRequest("https://preview.example/p/"+token),{params:Promise.resolve({token})});
const oldEnv={...process.env};
describe("opaque QR passenger entry",()=>{
 beforeEach(()=>{
  process.env.RLG_ENVIRONMENT="preview"; delete process.env.VERCEL_ENV;
  vi.mocked(resolvePlacementToken).mockResolvedValue(placement);
  vi.mocked(mintPlacementCookie).mockReturnValue("signed-proof");
  vi.mocked(recordPlacementEvent).mockResolvedValue(undefined);
 });
 afterEach(()=>{process.env={...oldEnv};vi.clearAllMocks()});
 it("fails closed in production without querying placement data",async()=>{
  process.env.VERCEL_ENV="production";
  const r=await get();expect(r.status).toBe(404);
  expect(resolvePlacementToken).not.toHaveBeenCalled();
 });
 it("returns 404 for unassigned or revoked placement",async()=>{
  vi.mocked(resolvePlacementToken).mockResolvedValue(null);
  const r=await get();expect(r.status).toBe(404);
  expect(mintPlacementCookie).not.toHaveBeenCalled();
  expect(recordPlacementEvent).not.toHaveBeenCalled();
 });
 it("redirects valid QR to the free guide with signed private context",async()=>{
  const r=await get();expect(r.status).toBe(303);
  expect(r.headers.get("location")).toBe("https://preview.example/discover");
  expect(r.headers.get("set-cookie")).toContain("HttpOnly");
  expect(r.headers.get("set-cookie")).toContain("SameSite=lax");
  expect(r.headers.get("referrer-policy")).toBe("no-referrer");
  expect(recordPlacementEvent).toHaveBeenCalledWith(placement,"raw_scan",undefined,expect.stringMatching(/^placement:raw_scan:[a-f0-9]{64}$/));
 });
 it("allows free browsing when QA scan persistence fails",async()=>{
  vi.mocked(recordPlacementEvent).mockRejectedValue(new Error("database unavailable"));
  const r=await get();expect(r.status).toBe(303);
  expect(r.headers.get("location")).toBe("https://preview.example/discover");
 });
});
