import { test } from "node:test";
import assert from "node:assert/strict";
import { waitForReportWindow } from "./rlg-report-clock.mjs";
const START=Date.parse("2026-12-25T18:00:00Z");
const iso=ms=>new Date(ms).toISOString();
function fakeClock(start=START,advance=true){
 let time=start;const sleeps=[];
 return {sleeps,now:()=>time,sleep:async ms=>{sleeps.push(ms);if(advance)time+=ms;}};
}
test("already-visible database rows require no delay",async()=>{
 const clock=fakeClock();assert.deepEqual(await waitForReportWindow([iso(START-100),iso(START-1)],clock),{waitMs:0,inWindow:2});assert.deepEqual(clock.sleeps,[]);
});
test("a row at the exclusive end must wait",async()=>{
 const clock=fakeClock();assert.deepEqual(await waitForReportWindow([iso(START)],clock),{waitMs:25,inWindow:1});assert.deepEqual(clock.sleeps,[25]);
});
test("two rows, one slightly ahead of the host: wait until both really qualify",async()=>{
 const clock=fakeClock();assert.deepEqual(await waitForReportWindow([iso(START-3000),iso(START+400)],clock),{waitMs:425,inWindow:2});assert.deepEqual(clock.sleeps,[425]);
});
test("excessive skew fails without waiting",async()=>{
 const clock=fakeClock();await assert.rejects(waitForReportWindow([iso(START+5000)],clock),/exceeds safe QA report wait/);assert.deepEqual(clock.sleeps,[]);
});
test("invalid persisted timestamp is rejected",async()=>{
 const clock=fakeClock();await assert.rejects(waitForReportWindow(["invalid"],clock),/invalid persisted timestamp/);assert.deepEqual(clock.sleeps,[]);
});
test("a row older than 30 days is not accepted",async()=>{
 const clock=fakeClock();await assert.rejects(waitForReportWindow([iso(START-30*86400000-1)],clock),/outside the local reporting clock/);
});
test("sleep does not bypass strict cutoff if host time fails to advance",async()=>{
 const clock=fakeClock(START,false);await assert.rejects(waitForReportWindow([iso(START+100)],clock),/outside the local reporting clock/);assert.deepEqual(clock.sleeps,[125]);
});
