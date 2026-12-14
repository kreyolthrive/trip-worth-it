import { isRlgAdmin, adminDenied } from "@/lib/rlgAdmin";
import { rlgService } from "@/lib/rlgDriverAuth";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Body = {kind?:unknown;id?:unknown;action?:unknown};
/** An authenticated admin still must not be vulnerable to cross-site writes. */
export async function POST(request:Request){
 if(!(await isRlgAdmin()))return adminDenied();
 const origin=request.headers.get("origin");
 if(!origin||origin!==new URL(request.url).origin) return Response.json({error:"Invalid request origin"},{status:403});
 const form=request.headers.get("content-type")?.includes("application/x-www-form-urlencoded");
 if(!form&&!request.headers.get("content-type")?.includes("application/json"))return Response.json({error:"JSON or form required"},{status:415});
 let body:Body;
 try{if(form){const fields=await request.formData();body={kind:fields.get("kind"),id:fields.get("id"),action:fields.get("action")};}else{body=await request.json();}if(!body||typeof body!=="object"||Array.isArray(body))throw Error();}
 catch{return Response.json({error:"Invalid review request"},{status:400});}
 if(typeof body.id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.id))
 return Response.json({error:"Invalid identifier"},{status:400});
 if(body.kind!=="claim"&&body.kind!=="enrollment")return Response.json({error:"Invalid review type"},{status:400});
 const allowed=body.kind==="claim"?["approve","reject","dispute"]:["approve","reject","suspend"];
 if(typeof body.action!=="string"||!allowed.includes(body.action))return Response.json({error:"Invalid review action"},{status:400});
 try{
  const rpc=body.kind==="claim"?"rlg_admin_review_ambassador_claim":"rlg_admin_review_ambassador_enrollment";
  const args=body.kind==="claim"?{p_claim_id:body.id,p_action:body.action}:{p_enrollment_id:body.id,p_action:body.action};
  const result=await rlgService<string>("rpc/"+rpc,{method:"POST",body:args});
  if(form)return Response.redirect(new URL("/internal/ambassadors",request.url),303);
  return Response.json({ok:true,result},{headers:{"Cache-Control":"no-store"}});
 }catch{return Response.json({error:"Claim not eligible or review unavailable"},{status:409});}
}
