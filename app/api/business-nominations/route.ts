import {validateNomination} from "@/lib/rlgBusinessNomination";
import {nominationConfig} from "@/lib/rlgBusinessNominationServer";
export const runtime="nodejs";
const reply=(body:object,status:number)=>Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
export async function POST(request:Request){
  const c=nominationConfig();
  if(!c)return reply({error:"Nominations are not enabled in this environment."},404);
  if(request.headers.get("origin")!==c.origin||new URL(request.url).origin!==c.origin||request.headers.get("sec-fetch-site")==="cross-site")return reply({error:"Invalid request origin."},403);
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")??""))return reply({error:"JSON required."},415);
  let input:unknown;
  try{
    const reader=request.body?.getReader();if(!reader)return reply({error:"Invalid nomination."},400);
    const chunks:Uint8Array[]=[];let size=0;
    try{while(true){const item=await reader.read();if(item.done)break;size+=item.value.byteLength;if(size>4096){await reader.cancel();return reply({error:"Nomination too large."},413);}chunks.push(item.value);}}
    finally{reader.releaseLock();}
    input=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));
  }catch{return reply({error:"Invalid nomination."},400);}
  const n=validateNomination(input);if(!n)return reply({error:"Please provide valid public business details and a reason."},400);
  try{
    const response=await fetch(c.base+"/rest/v1/rpc/rlg_submit_nomination_preview",{method:"POST",headers:{"Content-Type":"application/json",apikey:c.key,Authorization:"Bearer "+c.key},body:JSON.stringify({p_name:n.businessName,p_city:n.city,p_county:n.county,p_category:n.category,p_website:n.publicWebsite,p_reason:n.reason}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
    if(response.ok)return reply({status:"received_for_review"},202);
    if(response.status===400){const body=await response.json().catch(()=>null);if(body?.code==="P0001")return reply({error:"Nomination queue is full. Please retry tomorrow."},429);}
  }catch{/* No private storage details returned. */}
  return reply({error:"Nomination service unavailable."},503);
}
