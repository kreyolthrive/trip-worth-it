import {createHmac} from "node:crypto";
import {describe,expect,it} from "vitest";
import {verifyStripeTestEvent,hashStripePayload,stripeObjectId} from "./rlgStripeWebhook";
const secret="whsec_test_only_not_a_real_secret";
const t=1765731600;
const payload=JSON.stringify({id:"evt_testid",type:"payment_intent.succeeded",livemode:false,data:{object:{id:"pi_testid"}}});
const sign=(text:string,time=t)=>"t="+time+",v1="+createHmac("sha256",secret).update(String(time)+"."+text).digest("hex");
describe("Stripe test-only webhook verification",()=>{
 it("authenticates an exact raw payload with timestamp tolerance",()=>{
  expect(verifyStripeTestEvent(payload,sign(payload),secret,t*1000).id).toBe("evt_testid");
 });
 it("rejects modifications, stale signatures, missing signatures and live mode",()=>{
  expect(()=>verifyStripeTestEvent(payload+" ",sign(payload),secret,t*1000)).toThrow();
  expect(()=>verifyStripeTestEvent(payload,sign(payload),secret,(t+3600)*1000)).toThrow();
  expect(()=>verifyStripeTestEvent(payload,null,secret,t*1000)).toThrow();
  const live=payload.replace('"livemode":false','"livemode":true');
  expect(()=>verifyStripeTestEvent(live,sign(live),secret,t*1000)).toThrow();
 });
 it("hashes the identical event bytes for database replay detection",()=>{
  expect(hashStripePayload(payload)).toMatch(/^[0-9a-f]{64}$/);
  expect(hashStripePayload(payload)).not.toBe(hashStripePayload(payload+" "));
 });
 it("accepts only correctly shaped provider identifiers",()=>{
  expect(stripeObjectId("acct_test123","acct")).toBe("acct_test123");
  expect(()=>stripeObjectId("pi_test123","acct")).toThrow();
 });
});
