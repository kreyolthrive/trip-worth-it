// Local integration test only; no application clock or reporting cutoff changes.
import assert from "node:assert/strict";

const WINDOW_MS=30*86400000;
const MAX_WAIT_MS=5000;
const SAFETY_MARGIN_MS=25;

// Only wait when the latest real persisted row has not yet passed the
// exclusive end of the report window on the host clock. Never adjust "now",
// rewrite a timestamp, retry a failed report, or accept out-of-window rows.
export async function waitForReportWindow(timestamps,{
 now=Date.now,
 sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
}={}){
 assert(Array.isArray(timestamps)&&timestamps.length>0,"merchant evidence timestamps required");
 const times=timestamps.map(value=>typeof value==="string"?Date.parse(value):NaN);
 assert(times.every(Number.isFinite),"merchant evidence has an invalid persisted timestamp");
 const before=now();
 assert(Number.isFinite(before),"invalid QA host clock");
 const latest=Math.max(...times);
 const waitMs=latest>=before?latest-before+SAFETY_MARGIN_MS:0;
 assert(waitMs<=MAX_WAIT_MS,"database and Next clock skew exceeds safe QA report wait");
 if(waitMs>0) await sleep(waitMs);
 const after=now();
 assert(Number.isFinite(after)&&after>=before,"QA host clock moved backward or is invalid");
 const inWindow=times.filter(time=>time>=after-WINDOW_MS&&time<after).length;
 assert.equal(inWindow,times.length,"merchant evidence is outside the local reporting clock/window after bounded wait");
 return {waitMs,inWindow};
}
