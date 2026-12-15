import {describe,it,expect} from "vitest";
import {calculateConnectCommission,refundCommissionReversal} from "./rlgCommission";
const approved={grossCents:10001,commissionBps:375,currency:"usd" as const,agreementVersion:"approved-example",agreementAcceptedAt:"2026-12-01T00:00:00Z",connectedAccountId:"acct_testexample"};
describe("Connect commission accounting (test data only)",()=>{
 it("derives the platform fee and merchant proceeds from approved basis points",()=>{
  expect(calculateConnectCommission(approved)).toEqual({grossCents:10001,platformCommissionCents:375,merchantPreProcessingCents:9626,currency:"usd"});
 });
 it("rejects missing agreements, invalid accounts, and unsafe amounts",()=>{
  expect(()=>calculateConnectCommission({...approved,agreementVersion:""})).toThrow();
  expect(()=>calculateConnectCommission({...approved,connectedAccountId:""})).toThrow();
  expect(()=>calculateConnectCommission({...approved,grossCents:Number.MAX_SAFE_INTEGER+1})).toThrow();
  expect(()=>calculateConnectCommission({...approved,commissionBps:10001})).toThrow();
 });
 it("reconciles full and partial refunds without exceeding original fee",()=>{
  expect(refundCommissionReversal(375,10001,10001)).toBe(375);
  expect(refundCommissionReversal(375,10001,5000)).toBe(187);
  expect(()=>refundCommissionReversal(375,10001,10002)).toThrow();
 });
});
