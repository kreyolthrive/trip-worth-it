import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const originalEnv = { ...process.env };
function request(body: unknown, extraHeaders: Record<string,string> = {}) {
 return new Request("https://riderlocalguide.test/api/feedback", {
  method: "POST",
  headers: {"Content-Type": "application/json", ...extraHeaders},
  body: JSON.stringify(body)
 });
}
describe("public passenger feedback API", () => {
 beforeEach(() => {
  process.env.SUPABASE_URL = "https://test-only.supabase.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-key";
  process.env.FEEDBACK_ABUSE_SALT = "only-a-test-secret-do-not-deploy";
  delete process.env.FEEDBACK_TRUST_PROXY_IP;
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify("test-row-id"), {status: 200})));
 });
 afterEach(() => {
  vi.unstubAllGlobals();
  process.env = {...originalEnv};
 });
 it("accepts anonymous, attributed feedback and submits to restricted RPC", async () => {
  const response = await POST(request({useful:true,easy_to_use:false,rating:5,driver:"sample-driver",campaign:"miami_pilot"}));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ok:true});
  const [url,options] = vi.mocked(fetch).mock.calls[0];
  expect(String(url).endsWith("/rest/v1/rpc/rlg_submit_passenger_feedback")).toBe(true);
  const submitted = JSON.parse(String(options?.body));
  expect(submitted.p_useful).toBe(true);
  expect(submitted.p_easy_to_use).toBe(false);
  expect(submitted.p_driver_slug).toBe("sample-driver");
  expect(submitted.p_campaign_code).toBe("miami_pilot");
  expect(submitted.p_abuse_fingerprint).toMatch(/^[a-f0-9]{64}$/);
  expect(response.headers.get("set-cookie")).toContain("HttpOnly");
  expect(response.headers.get("set-cookie")).toContain("SameSite=Lax");
 });
 it("rejects empty, invalid rating and invalid category without database call", async () => {
  for (const body of [{}, {rating:0}, {rating:6}, {useful:true,category:"unexpected"}]) {
   expect((await POST(request(body))).status).toBe(400);
  }
  expect(fetch).not.toHaveBeenCalled();
 });
 it("rejects oversized payload without persisting", async () => {
  const response = await POST(request({comments:"a".repeat(7000)}));
  expect(response.status).toBe(413);
  expect(fetch).not.toHaveBeenCalled();
 });
 it("fails closed if persistence is unavailable", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("unavailable", {status: 503})));
  expect((await POST(request({useful:true}))).status).toBe(503);
 });
 it("fails closed without Supabase credentials", async () => {
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  expect((await POST(request({useful:true}))).status).toBe(503);
  expect(fetch).not.toHaveBeenCalled();
 });
 it("requires application/json", async () => {
  const response = await POST(new Request("https://riderlocalguide.test/api/feedback",{method:"POST",headers:{"Content-Type":"text/plain"},body:"hello"}));
  expect(response.status).toBe(415);
 });
 it("uses a stable fingerprint for a returning browser cookie", async () => {
  const first=await POST(request({useful:true}));
  const cookie=first.headers.get("set-cookie")?.split(";")[0] || "";
  await POST(request({useful:false},{Cookie:cookie}));
  const firstPayload=JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
  const secondPayload=JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body));
  expect(secondPayload.p_abuse_fingerprint).toBe(firstPayload.p_abuse_fingerprint);
 });
});
