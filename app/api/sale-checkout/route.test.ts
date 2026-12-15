import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/rlgDriverAuth",()=>({rlgService:vi.fn()}));
vi.mock("@/lib/rlgStripeSandbox",()=>({
 stripeSandboxConfig:vi.fn(()=>{throw Error("Not configured");}),
 stripeTestRequest:vi.fn(),
 validateCheckout:vi.fn()
}));
import {POST} from "./route";
import {stripeSandboxConfig} from "@/lib/rlgStripeSandbox";
import {rlgService} from "@/lib/rlgDriverAuth";
const request=(body:unknown, origin?:string)=>new Request("https://riderlocalguide.test/api/sale-checkout",{
 method:"POST",headers:{"content-type":"application/json",...(origin?{origin}:{})},
 body:JSON.stringify(body)
});
describe("sandbox sale checkout HTTP safety",()=>{
 beforeEach(()=>{vi.clearAllMocks();});
 afterEach(()=>{vi.resetAllMocks();});
 it("refuses checkout when sandbox activation is disabled",async()=>{
  const r=await POST(request({referralToken:"not-a-uuid",offerId:"not-a-uuid"},"https://riderlocalguide.test"));
  expect(r.status).toBe(503);
  expect(rlgService).not.toHaveBeenCalled();
 });
 it("refuses cross-origin payments before writing a reservation",async()=>{
  vi.mocked(stripeSandboxConfig).mockReturnValue({key:"sk_test_example",url:"https://test-project.supabase.co",service:"test-key"});
  const r=await POST(request({},"https://attacker.invalid"));
  expect(r.status).toBe(403);
  expect(rlgService).not.toHaveBeenCalled();
 });
 it("rejects invalid source referral and offer IDs",async()=>{
  vi.mocked(stripeSandboxConfig).mockReturnValue({key:"sk_test_example",url:"https://test-project.supabase.co",service:"test-key"});
  const r=await POST(request({referralToken:"bad",offerId:"bad"},"https://riderlocalguide.test"));
  expect(r.status).toBe(400);
  expect(rlgService).not.toHaveBeenCalled();
 });
});
