import "server-only";
import {createHash} from "node:crypto";
import {discoveryFeedbackConfig} from "./rlgDiscoveryFeedbackServer";
import {approvedImpactMerchants} from "./rlgMerchantImpactServer";
import {completeCount,merchantImpactLimit,merchantSlugPattern,rolling30Days} from "./rlgMerchantImpact";
import {completedMerchantWeek,summarizeWeeklyMerchantEvidence,type MerchantAnswers} from "./rlgMerchantCheckin";

type Config=NonNullable<ReturnType<typeof discoveryFeedbackConfig>>;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function merchantInvitationHash(token:string):string|null {
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)||Buffer.from(token,"base64url").toString("base64url")!==token) return null;
  return createHash("sha256").update("rlg-merchant-checkin-v1:"+token).digest("hex");
}
type Grant={id:string; businessSlug:string; businessName:string; weekStart:string};
const headers=(c:Config)=>({apikey:c.key,Authorization:"Bearer "+c.key});
export async function verifyMerchantInvitation(config:Config,token:string,now=new Date()):Promise<Grant|null>{
  const hash=merchantInvitationHash(token);
  if(!hash) return null;
  const q=new URLSearchParams({select:"id,business_slug,week_start,created_at,expires_at,revoked_at",test_run_id:"eq."+config.runId,token_hash:"eq."+hash,limit:"2"});
  const response=await fetch(config.url+"/rlg_merchant_checkin_grants_qa?"+q,{headers:headers(config),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(3500)});
  if(!response.ok) throw Error("Merchant grant unavailable");
  const rows:unknown=await response.json();
  if(!Array.isArray(rows)||rows.length>1) throw Error("Merchant grant unavailable");
  if(!rows.length) return null;
  const g=rows[0];
  if(!g||typeof g.id!=="string"||!uuid.test(g.id)||typeof g.business_slug!=="string"||!merchantSlugPattern.test(g.business_slug)||
    typeof g.week_start!=="string"||!completedMerchantWeek(g.week_start,now)||g.revoked_at!==null||
    typeof g.created_at!=="string"||typeof g.expires_at!=="string"||!Number.isFinite(Date.parse(g.created_at))||
    !Number.isFinite(Date.parse(g.expires_at))||Date.parse(g.created_at)>now.valueOf()||Date.parse(g.expires_at)<=now.valueOf()||
    Date.parse(g.expires_at)-Date.parse(g.created_at)>7*86400000) return null;
  const merchant=(await approvedImpactMerchants())?.find(m=>m.slug===g.business_slug);
  if(!merchant) return null;
  return {id:g.id,businessSlug:merchant.slug,businessName:merchant.business_name,weekStart:g.week_start};
}
export async function storeMerchantCheckin(config:Config,g:Grant,a:MerchantAnswers):Promise<"recorded"|"duplicate"|"denied">{
  const response=await fetch(config.url+"/rlg_merchant_checkins_qa",{method:"POST",
    headers:{...headers(config),"Content-Type":"application/json",Prefer:"return=minimal"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(3500),
    body:JSON.stringify({grant_id:g.id,test_run_id:config.runId,business_slug:g.businessSlug,week_start:g.weekStart,
      mentions:a.mentions,visits:a.visits,inquiries:a.inquiries,satisfaction:a.satisfaction,continue_intent:a.continueIntent,subscribe_intent:a.subscribeIntent})});
  if(response.status===201) return "recorded";
  const error=await response.json().catch(()=>null);
  if(response.status===409&&error?.code==="23505") return "duplicate";
  if([401,403].includes(response.status)&&error?.code==="42501") return "denied";
  throw Error("Merchant check-in storage unavailable");
}
export async function readMerchantWeeklyEvidence(slug:string,now=new Date()){
  const config=discoveryFeedbackConfig();
  if(!config||!merchantSlugPattern.test(slug)) return null;
  const merchant=(await approvedImpactMerchants())?.find(m=>m.slug===slug);if(!merchant) return null;
  const window=rolling30Days(now);
  const q=new URLSearchParams({select:"business_slug,week_start,mentions,visits,inquiries,satisfaction,continue_intent,subscribe_intent",test_run_id:"eq."+config.runId,business_slug:"eq."+slug,order:"week_start.asc",limit:String(merchantImpactLimit)});
  const response=await fetch(config.url+"/rlg_merchant_checkins_qa?"+q,{headers:{...headers(config),Prefer:"count=exact"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(3500)});
  if(!response.ok) throw Error("Merchant weekly evidence unavailable");
  const rows:unknown=await response.json();
  if(!Array.isArray(rows)||!completeCount(response.headers.get("content-range"),rows.length)) throw Error("Incomplete merchant weekly evidence");
  const mapped=rows.map(row=>{
    if(!row||typeof row!=="object"||Array.isArray(row)||Object.keys(row).length!==8||
      Object.keys(row).some(key=>!["business_slug","week_start","mentions","visits","inquiries","satisfaction","continue_intent","subscribe_intent"].includes(key))) throw Error("Invalid merchant weekly evidence");
    return {businessSlug:row.business_slug,weekStart:row.week_start,mentions:row.mentions,visits:row.visits,inquiries:row.inquiries,satisfaction:row.satisfaction,continueIntent:row.continue_intent,subscribeIntent:row.subscribe_intent};
  });
  if(!(await approvedImpactMerchants())?.some(m=>m.slug===slug)) return null;
  return {merchant,window,summary:summarizeWeeklyMerchantEvidence(slug,window,mapped)};
}
