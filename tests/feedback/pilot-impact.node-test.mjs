import {test} from "node:test";
import assert from "node:assert/strict";
import { IMPACT_COUNTS, IMPACT_FIELDS, parseQaImpactRows, totalImpact } from "../../lib/rlgPilotImpact.ts";
import { loadQaPilotImpact } from "../../lib/rlgPilotImpactServer.ts";
import { validateFeedback, summarizeQaFeedback } from "../../lib/rlgPilotFeedback.ts";
const runId="00000000-0000-4000-8000-000000000001";
const row=(scope,values={})=>({test_run_id:runId,scope,business_slug:scope==="business"?"synthetic-studio":null,...Object.fromEntries(IMPACT_COUNTS.map(k=>[k,0])),...values});
const guide=row("guide",{raw_scans:4,responses:1,new_discoveries:1,visit_maybe:1,very_useful:1});
const merchant=row("business",{outbound_clicks:3,responses:1,known_learned:1,visit_yes:1,would_return:1});
const driver=row("driver",{responses:2,driver_interest:1,driver_continue:2});
const rows=[guide,merchant,driver];
const env={RLG_FEEDBACK_QA:"DISPOSABLE_LOCAL_ONLY",RLG_ENVIRONMENT:"preview",RLG_LOCAL_APP_ORIGIN:"http://127.0.0.1:3000",RLG_LOCAL_POSTGREST_QA:"I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA",SUPABASE_URL:"http://127.0.0.1:54321",SUPABASE_SERVICE_ROLE_KEY:"a".repeat(48),RLG_LOCAL_POSTGREST_KEY:"a".repeat(48),RLG_PLACEMENT_QA_RUN_ID:runId,RLG_FEEDBACK_DRIVER_QA_KEY:"b".repeat(48),RLG_PLACEMENT_SIGNING_KEY:"c".repeat(48)};
const reply=(data,range,status=200)=>new Response(JSON.stringify(data),{status,headers:range?{"Content-Range":range}:{}});
test("merchant, guide and driver evidence stays separate; counts are observations",()=>{
 const parsed=parseQaImpactRows(rows,runId,"0-2/3");
 assert.deepEqual(parsed,rows);
 assert.equal(totalImpact(parsed,"guide","raw_scans"),4);
 assert.equal(totalImpact(parsed,"business","known_learned"),1);
 assert.equal(totalImpact(parsed,"driver","responses"),2);
});
test("empty exact-count snapshot is distinct from absent or incomplete evidence",()=>{
 assert.deepEqual(parseQaImpactRows([],runId,"*/0"),[]);
 for(const range of [null,"*/2","0-0/*"]) assert.throws(()=>parseQaImpactRows([],runId,range));
 for(const range of [null,"0-0/2","0-0/*","1-1/1"]) assert.throws(()=>parseQaImpactRows([guide],runId,range));
});
test("mixed runs, duplicate subjects and fields outside projection fail closed",()=>{
 for(const data of [[{...guide,test_run_id:"other"}],[guide,guide],[{...guide,driver_id:"private"}],[{...merchant,business_slug:null}],[{...guide,scope:["guide"]}]])
  assert.throws(()=>parseQaImpactRows(data,runId,"0-"+(data.length-1)+"/"+data.length));
});
test("negative, noninteger, unsafe or inconsistent counts and scope contamination are rejected",()=>{
 for(const invalid of [{...guide,raw_scans:-1},{...guide,raw_scans:1.5},{...guide,raw_scans:"4"},{...guide,raw_scans:Number.MAX_SAFE_INTEGER+1},{...merchant,visit_yes:0},{...guide,new_discoveries:0},{...driver,new_discoveries:1},{...driver,driver_interest:3},{...merchant,raw_scans:1},{...guide,outbound_clicks:1}])
  assert.throws(()=>parseQaImpactRows([invalid],runId,"0-0/1"));
 const tooMany=Array.from({length:501},(_,i)=>row("business",{business_slug:"business-"+i}));
 assert.throws(()=>parseQaImpactRows(tooMany,runId,"0-500/501"));
 assert.throws(()=>parseQaImpactRows([row("business",{outbound_clicks:Number.MAX_SAFE_INTEGER}),row("business",{business_slug:"other",outbound_clicks:1})],runId,"0-1/2"));
});
test("report reader refuses hosted, production or unconfigured targets before any fetch",async()=>{
 for(const overrides of [{VERCEL_ENV:"production"},{SUPABASE_URL:"https://production.invalid"},{RLG_FEEDBACK_QA:""},{RLG_LOCAL_POSTGREST_KEY:"wrong"},{RLG_PLACEMENT_QA_RUN_ID:"invalid"}]){
  let calls=0;
  assert.deepEqual(await loadQaPilotImpact({...env,...overrides},async()=>{calls++;throw Error("unexpected");}),{state:"disabled"});
  assert.equal(calls,0);
 }
});
test("report reader requests only safe projection for one QA run, with no redirects or writes",async()=>{
 const result=await loadQaPilotImpact(env,async(url,init)=>{
  const u=new URL(url);
  assert.equal(u.origin,env.SUPABASE_URL);
  assert.equal(u.pathname,"/rlg_pilot_impact_qa");
  assert.equal(u.searchParams.get("select"),IMPACT_FIELDS);
  assert.equal(u.searchParams.get("test_run_id"),"eq."+runId);
  assert.equal(init.method,"GET");assert.equal(init.redirect,"error");
  assert.equal(init.cache,"no-store");assert.equal(init.headers.Prefer,"count=exact");
  return reply(rows,"0-2/3");
 });
 assert.deepEqual(result,{state:"ready",rows,runId});
});
test("reader handles empty results, denied storage, errors and malformed snapshots without false zeros",async()=>{
 assert.deepEqual(await loadQaPilotImpact(env,async()=>reply([],"*/0")),{state:"ready",rows:[],runId});
 for(const request of [async()=>reply({},"*/0",403),async()=>reply(rows,"0-2/4"),async()=>{throw Error("private key or network failure");},async()=>new Response("invalid JSON",{status:200})])
  assert.deepEqual(await loadQaPilotImpact(env,request),{state:"unavailable"});
});
test("learned something new is separate from new discovery and previously familiar",()=>{
 const answers={newDiscovery:"known_learned",visitIntent:"maybe",usefulness:"very",returnIntent:"yes"};
 assert.ok(validateFeedback({kind:"passenger",businessSlug:"synthetic-studio",answers}));
 const summary=summarizeQaFeedback([{idempotency_key:"unique",kind:"passenger",business_slug:"synthetic-studio",answers,is_qa:true,test_run_id:runId,occurred_at:"2026-12-25T12:00:00Z"}],runId);
 assert.equal(summary.businesses[0].learnedSomethingNew,1);
 assert.equal(summary.businesses[0].newDiscoveries,0);
});
