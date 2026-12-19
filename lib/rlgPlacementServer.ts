import "server-only";
import { hashPlacementToken, isPlacementUsable, issuePlacementProof, verifyPlacementProof } from "@/lib/rlgPlacement";

type Placement = { id:string;status:"active"|"suspended"|"revoked";campaign_code:string;metadata:{qa_only?:boolean}|null };
type Assignment = { id:string;placement_id:string;driver_id:string;status:"active"|"ended"|"suspended"|"revoked";valid_from:string;valid_until:string|null };
type Driver = { id:string;status:string };
export type VerifiedPlacement = { placementId:string;assignmentId:string;driverId:string;campaignCode:string };
export const PLACEMENT_COOKIE="rlg_verified_placement";
const TTL_MS=15*60*1000;
function qaTrace(label: string) {
  // No token, identifier, key or customer data are written to logs.
  if (process.env.RLG_LOCAL_POSTGREST_QA === "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA" &&
      !process.env.VERCEL && !process.env.VERCEL_ENV &&
      process.env.SUPABASE_URL?.startsWith("http://127.0.0.1:")) {
    console.error("[rlg:placement:local-qa] lookup:", label);
  }
}
function config() {
 if(process.env.RLG_ENVIRONMENT!=="preview" || process.env.VERCEL_ENV==="production")throw Error("Placement access requires isolated preview");
 const previewRef=process.env.RLG_PREVIEW_SUPABASE_REF;
 const productionRef=process.env.RLG_PRODUCTION_SUPABASE_REF;
 const url=process.env.SUPABASE_URL?.trim().replace(/\/$/,"");
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
 // Explicit loopback-only PostgREST adapter for disposable local integration QA.
 // This cannot run inside Vercel or point to any remote/prod Supabase host.
 const local = process.env.RLG_LOCAL_POSTGREST_QA === "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA" &&
   !process.env.VERCEL && !process.env.VERCEL_ENV &&
   !!url && /^http:\/\/127\.0\.0\.1:[0-9]{2,5}$/.test(url) &&
   process.env.RLG_LOCAL_POSTGREST_KEY === key;
 if (!local && (!url||!key||!previewRef||!productionRef||previewRef===productionRef||
    previewRef==="rodtivwdexjxkdgjgpbl"||
    !/^[a-z0-9]{20}$/.test(previewRef)||!/^[a-z0-9]{20}$/.test(productionRef)||
    new URL(url).hostname!==`${previewRef}.supabase.co`)) {
   throw Error("Isolated Rider Local Guide preview database is required");
 }
 if(local && (!key || key.length<32 || process.env.RLG_LOCAL_POSTGREST_KEY!==key))
   throw Error("Disposable local PostgREST key missing");
 return {url:url!,key:key!,local};
}
async function read<T>(table:"rlg_vehicle_placements"|"rlg_vehicle_assignments"|"drivers",query:string):Promise<T[]> {
 const {url,key,local}=config();
 const response=await fetch(`${url}${local?"":"/rest/v1"}/${table}?${query}`,{headers:{apikey:key,Authorization:`Bearer ${key}`},cache:"no-store",signal:AbortSignal.timeout(3500)});
 if(!response.ok) { qaTrace(`REST ${table} HTTP ${response.status}`); throw Error("Placement lookup failed"); }
 return response.json() as Promise<T[]>;
}
export async function resolvePlacementToken(token:string):Promise<VerifiedPlacement|null>{
 let hash:string;
 try{hash=hashPlacementToken(token);}catch{qaTrace("token invalid shape");return null;}
 const placements=await read<Placement>("rlg_vehicle_placements",`select=id,status,campaign_code,metadata&token_hash=eq.${hash}&limit=1`);
 const placement=placements[0];
 if(!placement || placement.status!=="active" || placement.metadata?.qa_only!==true){ qaTrace("no active QA placement"); return null; }
 // Ask PostgREST for the current active assignment only. The SQL partial
 // unique index guarantees at most one active row per placement. Enforce the
 // validity window again in isPlacementUsable() below: never allow a future
 // or expired assignment to become valid because of a REST time-filter parse
 // or clock precision difference across the Next.js and Postgres processes.
 const assignments=await read<Assignment>("rlg_vehicle_assignments",`select=id,placement_id,driver_id,status,valid_from,valid_until&placement_id=eq.${placement.id}&status=eq.active&limit=2`);
 if(assignments.length!==1){ qaTrace(`expected one active assignment, got ${assignments.length}`); return null; }
 const assignment=assignments[0];
 if(!isPlacementUsable(placement,assignment)){ qaTrace("assignment timestamp validity failed"); return null; }
 const drivers=await read<Driver>("drivers",`select=id,status&id=eq.${assignment.driver_id}&status=eq.active&limit=1`);
 if(drivers.length!==1){ qaTrace("no active driver"); return null; }
 return {placementId:placement.id,assignmentId:assignment.id,driverId:assignment.driver_id,campaignCode:placement.campaign_code};
}
export async function revalidatePlacementProof(token:string|undefined):Promise<VerifiedPlacement|null>{
 const secret=process.env.RLG_PLACEMENT_SIGNING_KEY;
 if(!secret||secret.length<32||!token||token.length>2048)return null;
 const proof=verifyPlacementProof(token,secret);
 if(!proof)return null;
 const placements=await read<Placement>("rlg_vehicle_placements",`select=id,status,campaign_code,metadata&id=eq.${proof.placementId}&limit=1`);
 const placement=placements[0];
 if(!placement||placement.status!=="active"||placement.metadata?.qa_only!==true||placement.campaign_code!==proof.campaignCode)return null;
 const assignments=await read<Assignment>("rlg_vehicle_assignments",`select=id,placement_id,driver_id,status,valid_from,valid_until&id=eq.${proof.assignmentId}&placement_id=eq.${proof.placementId}&driver_id=eq.${proof.driverId}&limit=1`);
 if(assignments.length!==1||!isPlacementUsable(placement,assignments[0]))return null;
 const drivers=await read<Driver>("drivers",`select=id,status&id=eq.${proof.driverId}&status=eq.active&limit=1`);
 if(drivers.length!==1)return null;
 return {placementId:proof.placementId,assignmentId:proof.assignmentId,driverId:proof.driverId,campaignCode:proof.campaignCode};
}
export function mintPlacementCookie(v:VerifiedPlacement):string {
 const secret=process.env.RLG_PLACEMENT_SIGNING_KEY;
 if(!secret||secret.length<32)throw Error("Signing is not configured");
 return issuePlacementProof({...v,expiresAt:Date.now()+TTL_MS},secret);
}
export async function recordPlacementEvent(v:VerifiedPlacement,eventType:"raw_scan"|"business_action_click",businessSlug?:string,idempotencyKey?:string):Promise<void>{
 if(process.env.VERCEL_ENV==="production" || process.env.RLG_ENVIRONMENT!=="preview")throw Error("Placement event writes are preview-only");
 const qaRun=process.env.RLG_PLACEMENT_QA_RUN_ID;
 if(!qaRun || !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(qaRun))throw Error("A valid QA run identifier is required");
 if(businessSlug && !/^[a-z0-9][a-z0-9-]{0,99}$/.test(businessSlug))throw Error("Invalid business identifier");
 if(!idempotencyKey || !/^placement:(raw_scan|business_action_click):[a-f0-9]{64}$/.test(idempotencyKey))throw Error("Stable idempotency key required");
 const {url,key,local}=config();
 const response=await fetch(url+(local?"":"/rest/v1")+"/rlg_placement_events?on_conflict=idempotency_key",{method:"POST",headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json",Prefer:"return=minimal,resolution=ignore-duplicates"},body:JSON.stringify({
  placement_id:v.placementId,assignment_id:v.assignmentId,driver_id:v.driverId,campaign_code:v.campaignCode,
  event_type:eventType,business_slug:businessSlug||null,idempotency_key:idempotencyKey,
  is_qa:true,test_run_id:qaRun,
  metadata:{source:"verified_server_placement",environment:"preview"}
 }),cache:"no-store",signal:AbortSignal.timeout(3500)});
 if(!response.ok) {
   // Diagnose ephemeral loopback QA without logging JWTs, raw QR tokens, or
   // service-role credentials. Keep hosted application errors generic.
   if (local) {
     let issue: {code?:string;message?:string} = {};
     try { issue = await response.json() as {code?:string;message?:string}; } catch {}
     const code = typeof issue.code === "string" && /^[A-Z0-9]{3,12}$/.test(issue.code) ? issue.code : "UNKNOWN";
     const message = typeof issue.message === "string"
       ? issue.message.replace(/[^a-zA-Z0-9 _.,:()/-]/g, "?").slice(0,160) : "";
     console.error("[rlg:placement:local-qa] event POST rejected",response.status,code,message);
   }
   throw Error("Placement event persistence failed");
 }
}
