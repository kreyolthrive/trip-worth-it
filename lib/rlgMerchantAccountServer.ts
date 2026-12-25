import "server-only";
import {merchantEntitlements} from "./rlgMerchantEntitlements";
import {completeCount,merchantImpactLimit,merchantSlugPattern,rolling30Days,selectMerchantWindowRows,summarizeMerchantImpact,merchantImpactCsv} from "./rlgMerchantImpact";
import {summarizeWeeklyMerchantEvidence,merchantWeeklyCsv} from "./rlgMerchantCheckin";

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const refPattern=/^[a-z0-9]{20}$/;
export const merchantSessionCookie="__Host-rlg-merchant-preview";
export const merchantCookieOptions={httpOnly:true,secure:true,sameSite:"strict" as const,path:"/"};
export class MerchantAccountError extends Error {
  constructor(public status:401|403|429|503){super("Merchant account unavailable");}
}
export function merchantAccountConfig(env=process.env){
  const ref=env.RLG_PREVIEW_SUPABASE_REF,production=env.RLG_PRODUCTION_SUPABASE_REF;
  const base=env.SUPABASE_URL,origin=env.RLG_MERCHANT_PREVIEW_ORIGIN;
  const publishable=env.RLG_PREVIEW_PUBLISHABLE_KEY,service=env.SUPABASE_SERVICE_ROLE_KEY,runId=env.RLG_MERCHANT_PREVIEW_RUN_ID;
  if(env.RLG_MERCHANT_ACCOUNT!=="ISOLATED_PREVIEW_READ_ONLY"||env.VERCEL_ENV!=="preview"||env.RLG_ENVIRONMENT!=="preview"||
    env.RLG_LOCAL_POSTGREST_QA||!ref||!production||!refPattern.test(ref)||!refPattern.test(production)||ref===production||
    base!=="https://"+ref+".supabase.co"||!origin||!publishable?.startsWith("sb_publishable_")||
    !service||service.length<32||service===publishable||!runId||!uuid.test(runId)) return null;
  try{const url=new URL(origin);if(url.protocol!=="https:"||url.origin!==origin||url.username||url.password||!url.hostname.endsWith(".vercel.app"))return null;}catch{return null;}
  return {base,origin,publishable,service,runId};
}
type Config=NonNullable<ReturnType<typeof merchantAccountConfig>>;
type Obj=Record<string,unknown>;
const obj=(value:unknown):value is Obj=>!!value&&typeof value==="object"&&!Array.isArray(value);
export function validMerchantAccessToken(value:unknown):value is string {
  return typeof value==="string"&&value.length>=30&&value.length<=3500&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
}
async function request(url:string,init:RequestInit={}){
  try{return await fetch(url,{...init,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});}
  catch{throw new MerchantAccountError(503);}
}
async function json(response:Response):Promise<unknown>{try{return await response.json();}catch{throw new MerchantAccountError(503);}}
const authHeaders=(c:Config,token:string)=>({apikey:c.publishable,Authorization:"Bearer "+token});
const serviceHeaders=(c:Config)=>({apikey:c.service,Authorization:"Bearer "+c.service});
async function rows(c:Config,table:string,filters:Record<string,string>,headers:Record<string,string>,limit=merchantImpactLimit){
  const response=await request(c.base+"/rest/v1/"+table+"?"+new URLSearchParams({...filters,limit:String(limit)}),{headers:{...headers,Prefer:"count=exact"}});
  if(!response.ok)throw new MerchantAccountError(response.status===401?401:503);
  const data=await json(response);
  if(!Array.isArray(data)||!completeCount(response.headers.get("content-range"),data.length)||data.length>limit)throw new MerchantAccountError(503);
  return data;
}
async function identity(c:Config,token:string){
  if(!validMerchantAccessToken(token))throw new MerchantAccountError(401);
  const response=await request(c.base+"/auth/v1/user",{headers:authHeaders(c,token)});
  if(!response.ok)throw new MerchantAccountError([401,403].includes(response.status)?401:503);
  const user=await json(response);
  if(!obj(user)||typeof user.id!=="string"||!uuid.test(user.id)||user.is_anonymous!==false||
    typeof user.email_confirmed_at!=="string"||!Number.isFinite(Date.parse(user.email_confirmed_at)))throw new MerchantAccountError(401);
  return user.id;
}
export async function merchantAccount(c:Config,token:string){
  const userId=await identity(c,token);
  // The user's bearer, not the service key, reads the membership through RLS.
  const memberships=await rows(c,"rlg_merchant_account_memberships_preview",{select:"user_id,business_id,active",user_id:"eq."+userId,active:"eq.true"},authHeaders(c,token),2);
  if(memberships.length!==1)throw new MerchantAccountError(memberships.length===0?403:503);
  const m=memberships[0];
  if(!obj(m)||m.user_id!==userId||m.active!==true||typeof m.business_id!=="string"||!uuid.test(m.business_id))throw new MerchantAccountError(403);
  // The current publication view is service-only. No caller-selected business.
  const approved=await rows(c,"rlg_public_verified_businesses",{select:"id,slug,business_name",id:"eq."+m.business_id},serviceHeaders(c),2);
  if(approved.length!==1)throw new MerchantAccountError(approved.length===0?403:503);
  const b=approved[0];
  if(!obj(b)||b.id!==m.business_id||typeof b.slug!=="string"||!merchantSlugPattern.test(b.slug)||typeof b.business_name!=="string"||
    !b.business_name.trim()||b.business_name.length>200)throw new MerchantAccountError(403);
  return {userId,businessId:m.business_id,slug:b.slug,businessName:b.business_name};
}
export async function signInMerchant(c:Config,email:string,password:string){
  const response=await request(c.base+"/auth/v1/token?grant_type=password",{method:"POST",headers:{apikey:c.publishable,"Content-Type":"application/json"},
    body:JSON.stringify({email,password})});
  if(!response.ok)throw new MerchantAccountError(response.status===429?429:[400,401,403].includes(response.status)?401:503);
  const session=await json(response);
  if(!obj(session)||!validMerchantAccessToken(session.access_token)||typeof session.expires_in!=="number"||
    !Number.isSafeInteger(session.expires_in)||session.expires_in<=0||session.token_type!=="bearer")throw new MerchantAccountError(503);
  await merchantAccount(c,session.access_token);
  return {token:session.access_token,maxAge:Math.min(session.expires_in,900)};
}
export async function signOutMerchant(c:Config,token:string|undefined){
  if(!validMerchantAccessToken(token))return;
  // Clear the browser cookie even when Auth revocation is unavailable.
  await request(c.base+"/auth/v1/logout?scope=local",{method:"POST",headers:authHeaders(c,token)}).catch(()=>null);
}
export async function readMerchantAccountReport(c:Config,token:string,now=new Date()){
  const account=await merchantAccount(c,token),window=rolling30Days(now),slug=account.slug;
  const scope={test_run_id:"eq."+c.runId,business_slug:"eq."+slug};
  const [passengerRows,weeklyRows]=await Promise.all([
    rows(c,"rlg_discovery_feedback_qa",{...scope,select:"business_slug,novelty,intent,created_at",order:"created_at.asc"},serviceHeaders(c)),
    rows(c,"rlg_merchant_checkins_qa",{...scope,select:"business_slug,week_start,mentions,visits,inquiries,satisfaction,continue_intent,subscribe_intent",order:"week_start.asc"},serviceHeaders(c)),
  ]);
  const mapped=weeklyRows.map(row=>{
    if(!obj(row)||Object.keys(row).length!==8||Object.keys(row).some(k=>!["business_slug","week_start","mentions","visits","inquiries","satisfaction","continue_intent","subscribe_intent"].includes(k)))throw new MerchantAccountError(503);
    return {businessSlug:row.business_slug,weekStart:row.week_start,mentions:row.mentions,visits:row.visits,inquiries:row.inquiries,satisfaction:row.satisfaction,continueIntent:row.continue_intent,subscribeIntent:row.subscribe_intent};
  });
  const passenger=summarizeMerchantImpact(slug,window,selectMerchantWindowRows(slug,window,passengerRows));
  const weekly=summarizeWeeklyMerchantEvidence(slug,window,mapped);
  // Check both live membership and current approval again before returning anything.
  const latest=await merchantAccount(c,token);
  if(latest.userId!==account.userId||latest.businessId!==account.businessId||latest.slug!==slug)throw new MerchantAccountError(403);
  return {businessName:latest.businessName,passenger,weekly,entitlements:merchantEntitlements(latest.businessId,null,now.getTime())};
}
export function accountReportCsv(report:Awaited<ReturnType<typeof readMerchantAccountReport>>){
  return merchantImpactCsv(report.passenger)+"\r\n"+merchantWeeklyCsv(report.passenger.businessSlug,report.passenger.window,report.weekly);
}
