import "server-only";
import { createHash } from "node:crypto";
import { hashPlacementToken, isPlacementUsable, issuePlacementProof, verifyPlacementProof } from "@/lib/rlgPlacement";

type Placement = { id:string;status:"active"|"suspended"|"revoked";campaign_code:string };
type Assignment = { id:string;placement_id:string;driver_id:string;status:"active"|"ended"|"suspended"|"revoked";valid_from:string;valid_until:string|null };
type Driver = { id:string;status:string };
export type VerifiedPlacement = { placementId:string;assignmentId:string;driverId:string;campaignCode:string };
export const PLACEMENT_COOKIE="rlg_verified_placement";
const TTL_MS=15*60*1000;
function config() {
 if(process.env.RLG_ENVIRONMENT!=="preview" || process.env.VERCEL_ENV==="production")throw Error("Placement access requires isolated preview");
 const previewRef=process.env.RLG_PREVIEW_SUPABASE_REF;
 const productionRef=process.env.RLG_PRODUCTION_SUPABASE_REF;
 const url=process.env.SUPABASE_URL?.trim().replace(/\/$/,"");
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
 if(!url||!key||!previewRef||!productionRef||previewRef===productionRef||
 !/^[a-z0-9]{20}$/.test(previewRef)||!/^[a-z0-9]{20}$/.test(productionRef)||
 new URL(url).hostname!==`${previewRef}.supabase.co`)throw Error("Isolated Rider Local Guide preview database is required");
 return {url,key};
}
async function read<T>(table:"rlg_vehicle_placements"|"rlg_vehicle_assignments"|"drivers",query:string):Promise<T[]> {
 const {url,key}=config();
 const response=await fetch(`${url}/rest/v1/${table}?${query}`,{headers:{apikey:key,Authorization:`Bearer ${key}`},cache:"no-store",signal:AbortSignal.timeout(3500)});
 if(!response.ok)throw Error("Placement lookup failed");
 return response.json() as Promise<T[]>;
}
export async function resolvePlacementToken(token:string):Promise<VerifiedPlacement|null>{
 let hash:string;
 try{hash=hashPlacementToken(token);}catch{return null;}
 const placements=await read<Placement>("rlg_vehicle_placements",`select=id,status,campaign_code&token_hash=eq.${hash}&limit=1`);
 const placement=placements[0];
 if(!placement || placement.status!=="active")return null;
 const now=new Date().toISOString();
 const assignments=await read<Assignment>("rlg_vehicle_assignments",`select=id,placement_id,driver_id,status,valid_from,valid_until&placement_id=eq.${placement.id}&status=eq.active&valid_from=lte.${encodeURIComponent(now)}&or=(valid_until.is.null,valid_until.gt.${encodeURIComponent(now)})&limit=2`);
 if(assignments.length!==1)return null;
 const assignment=assignments[0];
 if(!isPlacementUsable(placement,assignment))return null;
 const drivers=await read<Driver>("drivers",`select=id,status&id=eq.${assignment.driver_id}&status=eq.active&limit=1`);
 if(drivers.length!==1)return null;
 return {placementId:placement.id,assignmentId:assignment.id,driverId:assignment.driver_id,campaignCode:placement.campaign_code};
}
export async function revalidatePlacementProof(token:string|undefined):Promise<VerifiedPlacement|null>{
 const secret=process.env.RLG_PLACEMENT_SIGNING_KEY;
 if(!secret||secret.length<32||!token||token.length>2048)return null;
 const proof=verifyPlacementProof(token,secret);
 if(!proof)return null;
 const placements=await read<Placement>("rlg_vehicle_placements",`select=id,status,campaign_code&id=eq.${proof.placementId}&limit=1`);
 const placement=placements[0];
 if(!placement||placement.status!=="active"||placement.campaign_code!==proof.campaignCode)return null;
 const assignments=await read<Assignment>("rlg_vehicle_assignments",`select=id,placement_id,driver_id,status,valid_from,valid_until&id=eq.${proof.assignmentId}&placement_id=eq.${proof.placementId}&driver_id=eq.${proof.driverId}&limit=1`);
 if(assignments.length!==1||!isPlacementUsable(placement,assignments[0]))return null;
 const drivers=await read<Driver>("drivers",`select=id,status&id=eq.${proof.driverId}&status=eq.active&limit=1`);
 if(drivers.length!==1)return null;
 return {placementId:proof.placementId,assignmentId:proof.assignmentId,driverId:proof.driverId,campaignCode:proof.campaignCode};
}
/** Stable per signed QR visit and action. A replay may never add a second row. */
export function placementEventKey(signedProof:string,eventType:"raw_scan"|"business_action_click",businessSlug?:string):string {
 if(!signedProof || signedProof.length>2048 || (eventType==="business_action_click" && !businessSlug))throw Error("Invalid placement event context");
 return "placement:"+eventType+":"+createHash("sha256").update(signedProof+"\n"+eventType+"\n"+(businessSlug||"")).digest("hex");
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
 const {url,key}=config();
 const response=await fetch(url+"/rest/v1/rlg_placement_events",{method:"POST",headers:{apikey:key,Authorization:`Bearer ${key}`,"Content-Type":"application/json",Prefer:"return=minimal,resolution=ignore-duplicates"},body:JSON.stringify({
  placement_id:v.placementId,assignment_id:v.assignmentId,driver_id:v.driverId,campaign_code:v.campaignCode,
  event_type:eventType,business_slug:businessSlug||null,idempotency_key:idempotencyKey,
  is_qa:true,test_run_id:qaRun,
  metadata:{source:"verified_server_placement",environment:"preview"}
 }),cache:"no-store",signal:AbortSignal.timeout(3500)});
 if(!response.ok)throw Error("Placement event persistence failed");
}
