import {createHmac} from "node:crypto";
import {beforeEach,afterEach,describe,expect,it,vi} from "vitest";
vi.mock("@/lib/rlgStripeSandbox",()=>({stripeSandboxConfig:vi.fn()}));
vi.mock("@/lib/rlgDriverAuth",()=>({rlgService:vi.fn()}));
import {POST} from "./route";
import {stripeSandboxConfig} from "@/lib/rlgStripeSandbox";
import {rlgService} from "@/lib/rlgDriverAuth";

const secret="whsec_test_only_ledger_verification";
const transactionId="6d50d704-8bb7-4b8b-9a89-d44f885549cb";
const event={id:"evt_example123",type:"payment_intent.succeeded",livemode:false,data:{object:{id:"pi_example123"}}};
const stamp=()=>Math.floor(Date.now()/1000);
function signed(body:string,signatureValid=true){
 const t=stamp(), signature=createHmac("sha256",secret).update(String(t)+"."+body).digest("hex");
 return new Request("https://riderlocalguide.test/api/stripe/sale-webhook",{method:"POST",headers:{"stripe-signature":`t=${t},v1=${signatureValid?signature:"a".repeat(64)}`},body});
}
const body=JSON.stringify(event);
describe("Stripe sale webhook HTTP boundary",()=>{
 beforeEach(()=>{
  process.env.STRIPE_TEST_WEBHOOK_SECRET=secret;
  vi.mocked(stripeSandboxConfig).mockReturnValue({key:"sk_test_fake",url:"https://test.invalid",service:"not-a-real-key"});
  vi.mocked(rlgService).mockResolvedValue("processed");
  vi.stubGlobal("fetch",vi.fn(async()=>new Response(JSON.stringify({livemode:false,id:"pi_example123",amount:10000,application_fee_amount:300,currency:"usd",status:"succeeded",latest_charge:"ch_example123",transfer_data:{destination:"acct_example123"},metadata:{rlg_transaction_id:transactionId}}),{status:200})));
 });
 afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();delete process.env.STRIPE_TEST_WEBHOOK_SECRET;});
 it("rejects unsigned and tampered events before reading financial data",async()=>{
  expect((await POST(new Request("https://riderlocalguide.test/api/stripe/sale-webhook",{method:"POST",body}))).status).toBe(400);
  expect((await POST(signed(body,false))).status).toBe(400);
  expect(rlgService).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
 });
 it("rejects a signed live-mode event",async()=>{
  const live=JSON.stringify({...event,livemode:true});
  expect((await POST(signed(live))).status).toBe(400);
  expect(rlgService).not.toHaveBeenCalled();
 });
 it("reconciles a signed sandbox payment through the existing database RPC",async()=>{
  const result=await POST(signed(body));
  expect(result.status).toBe(200);
  expect(rlgService).toHaveBeenCalledTimes(1);
  const [rpc,opts]=vi.mocked(rlgService).mock.calls[0];
  expect(rpc).toBe("rpc/rlg_apply_sale_stripe_webhook");
  const data=opts?.body as Record<string,unknown>;
  expect(data.p_transaction_id).toBe(transactionId);
  expect(data.p_application_fee_cents).toBe(300);
  expect(data.p_destination).toBe("acct_example123");
 });
 it("returns retryable failure if the test database reconciliation fails",async()=>{
  vi.mocked(rlgService).mockRejectedValue(new Error("test database unavailable"));
  expect((await POST(signed(body))).status).toBe(503);
 });
 it("does not run when the test-only configuration is disabled",async()=>{
  vi.mocked(stripeSandboxConfig).mockImplementation(()=>{throw new Error("Disabled")});
  expect((await POST(signed(body))).status).toBe(503);
  expect(rlgService).not.toHaveBeenCalled();
 });
});