import {discoveryFeedbackConfig} from "@/lib/rlgDiscoveryFeedbackServer";
import {parseMerchantAnswers} from "@/lib/rlgMerchantCheckin";
import {verifyMerchantInvitation,storeMerchantCheckin} from "@/lib/rlgMerchantCheckinServer";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:object,status:number)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"}});
export async function POST(request:Request){
  const config=discoveryFeedbackConfig();
  if(!config) return reply({error:"Check-in unavailable."},404);
  if(request.headers.get("origin")!==config.origin||request.headers.get("sec-fetch-site")==="cross-site") return reply({error:"Invalid request."},403);
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")??"")) return reply({error:"JSON required."},415);
  const authorization=request.headers.get("authorization")??"";
  if(!/^Bearer [A-Za-z0-9_-]{43}$/.test(authorization)) return reply({error:"Current merchant invitation required."},401);
  const token=authorization.slice(7);
  let body:unknown;
  try{
    const reader=request.body?.getReader();if(!reader) return reply({error:"Invalid request."},400);
    const chunks:Uint8Array[]=[];let size=0;
    while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>2048){await reader.cancel();return reply({error:"Request too large."},413);}chunks.push(next.value);}
    body=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  }catch{return reply({error:"Invalid request."},400);}
  if(!body||typeof body!=="object"||Array.isArray(body)) return reply({error:"Invalid request."},400);
  const input=body as Record<string,unknown>;
  const inspect=input.action==="inspect"&&Object.keys(input).length===1;
  const answers=input.action==="submit"&&Object.keys(input).length===2?parseMerchantAnswers(input.answers):null;
  if(!inspect&&!answers) return reply({error:"Choose valid answers; leave unknown counts blank."},400);
  try{
    const grant=await verifyMerchantInvitation(config,token);
    if(!grant)return reply({error:"Current merchant invitation required."},403);
    if(inspect)return reply({businessName:grant.businessName,weekStart:grant.weekStart},200);
    const result=await storeMerchantCheckin(config,grant,answers!);
    if(result==="duplicate")return reply({error:"A report for this business and week already exists."},409);
    if(result==="denied")return reply({error:"Merchant permission is no longer active."},403);
    return reply({ok:true},201);
  }catch{return reply({error:"Check-in was not confirmed. Please retry."},503);}
}
