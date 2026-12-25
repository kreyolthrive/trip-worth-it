import {afterEach,describe,expect,it,vi} from "vitest";
import {readDiscoveryFeedbackSummary} from "./rlgDiscoveryFeedbackServer";
const config={origin:"http://127.0.0.1:3000",url:"http://127.0.0.1:4000",key:"qa",runId:"11111111-2222-4333-8444-555555555555",signingKey:"qa"};
const row={responses:3,novelty_answered:2,new_business:1,known_learned:1,not_this_time:0,intent_answered:1,intent_yes:1,intent_maybe:0,intent_no:0};
afterEach(()=>vi.unstubAllGlobals());
describe("QA discovery feedback report",()=>{
 it("reads only aggregate data for current run",async()=>{
  const fetcher=vi.fn().mockResolvedValue(Response.json([row]));vi.stubGlobal("fetch",fetcher);
  expect(await readDiscoveryFeedbackSummary(config)).toEqual(row);
  expect(fetcher.mock.calls[0][0]).toContain("test_run_id=eq."+config.runId);
 });
 it("distinguishes empty data from storage failure or inconsistent counts",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(new Response(null,{status:503})).mockResolvedValueOnce(Response.json([{...row,new_business:3}])));
  expect((await readDiscoveryFeedbackSummary(config)).responses).toBe(0);
  await expect(readDiscoveryFeedbackSummary(config)).rejects.toThrow();
  await expect(readDiscoveryFeedbackSummary(config)).rejects.toThrow();
 });
});
