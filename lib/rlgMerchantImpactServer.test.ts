import {afterEach,describe,expect,it,vi} from "vitest";
import { discoveryFeedbackConfig } from "./rlgDiscoveryFeedbackServer";
import { approvedImpactMerchants, readMerchantImpact } from "./rlgMerchantImpactServer";
vi.mock("./rlgDiscoveryFeedbackServer",()=>({discoveryFeedbackConfig:vi.fn()}));
const config={url:"http://127.0.0.1:4000",key:"qa",signingKey:"qa",origin:"http://127.0.0.1:3000",runId:"11111111-2222-4333-8444-555555555555"};
const merchant={slug:"the-compere-touch",business_name:"The Compere Touch"};
const rows = (values:unknown[], range?: string) => Response.json(values,{headers:{"content-range":range??(values.length?'0-'+(values.length-1)+'/'+values.length:'*/0')}});
afterEach(()=>vi.unstubAllGlobals());
describe("merchant impact storage boundary",()=>{
  it("does not access data without isolated config",async()=>{
    vi.mocked(discoveryFeedbackConfig).mockReturnValue(null);const fetcher=vi.fn();vi.stubGlobal("fetch",fetcher);
    expect(await approvedImpactMerchants()).toBeNull();expect(await readMerchantImpact(merchant.slug)).toBeNull();expect(fetcher).not.toHaveBeenCalled();
  });
  it("scopes report to approved merchant, QA run, exact dates and whitelisted columns",async()=>{
    vi.mocked(discoveryFeedbackConfig).mockReturnValue(config);
    const fetcher=vi.fn().mockResolvedValueOnce(rows([merchant])).mockResolvedValueOnce(rows([{business_slug:merchant.slug,novelty:"new",intent:"yes",created_at:"2026-12-24T00:00:00Z"}])).mockResolvedValueOnce(rows([merchant]));
    vi.stubGlobal("fetch",fetcher);
    const result=await readMerchantImpact(merchant.slug,new Date("2026-12-25T00:00:00Z"));
    expect(result?.report.responses).toBe(1);
    const url=new URL(fetcher.mock.calls[1][0]);
    expect(url.searchParams.get("test_run_id")).toBe("eq."+config.runId);
    expect(url.searchParams.get("business_slug")).toBe("eq."+merchant.slug);
    expect(url.searchParams.getAll("created_at")).toEqual(["gte.2026-11-25T00:00:00.000Z","lt.2026-12-25T00:00:00.000Z"]);
    expect(url.searchParams.get("select")).toBe("business_slug,novelty,intent,created_at");
    expect(fetcher.mock.calls[1][1]).toMatchObject({cache:"no-store",redirect:"error",headers:{Prefer:"count=exact"}});
  });
  it("refuses withdrawn and unknown merchants",async()=>{
    vi.mocked(discoveryFeedbackConfig).mockReturnValue(config);
    const fetcher=vi.fn().mockResolvedValueOnce(rows([])).mockResolvedValueOnce(rows([merchant])).mockResolvedValueOnce(rows([])).mockResolvedValueOnce(rows([]));vi.stubGlobal("fetch",fetcher);
    expect(await readMerchantImpact(merchant.slug)).toBeNull();expect(await readMerchantImpact(merchant.slug)).toBeNull();
  });
  it("refuses truncated data instead of showing partial performance",async()=>{
    vi.mocked(discoveryFeedbackConfig).mockReturnValue(config);
    vi.stubGlobal("fetch",vi.fn().mockResolvedValueOnce(rows([merchant])).mockResolvedValueOnce(rows([],"*/50")));
    await expect(readMerchantImpact(merchant.slug)).rejects.toThrow("Incomplete impact evidence");
  });
});
