import {NextRequest,NextResponse} from "next/server";
import {merchantAccountConfig,merchantSessionCookie,merchantCookieOptions,MerchantAccountError,readMerchantAccountReport,accountReportCsv,signInMerchant,signOutMerchant} from "@/lib/rlgMerchantAccountServer";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
const reply=(data:object,status=200)=>NextResponse.json(data,{status,headers});
function failure(error:unknown){
 const status=error instanceof MerchantAccountError?error.status:503;
 return reply({error:status===401?"Sign in with your approved merchant account.":status===403?"No currently approved business is linked to this account.":status===429?"Too many attempts. Please try again later.":"Merchant account evidence is unavailable."},status);
}
export async function GET(request:NextRequest){
 const c=merchantAccountConfig();if(!c)return reply({error:"Merchant portal is not enabled."},404);
 const params=request.nextUrl.searchParams;
 if([...params.keys()].some(k=>k!=="format")||params.getAll("format").length>1||(params.has("format")&&params.get("format")!=="csv"))return reply({error:"Invalid request."},400);
 try{
  const report=await readMerchantAccountReport(c,request.cookies.get(merchantSessionCookie)?.value??"");
  if(params.get("format")==="csv")return new Response(accountReportCsv(report),{headers:{...headers,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":"attachment; filename=rlg-preview-merchant-impact.csv"}});
  return reply(report);
 }catch(error){return failure(error);}
}
export async function POST(request:NextRequest){
 const c=merchantAccountConfig();if(!c)return reply({error:"Merchant portal is not enabled."},404);
 if(request.headers.get("origin")!==c.origin||request.nextUrl.origin!==c.origin||request.headers.get("sec-fetch-site")==="cross-site")return reply({error:"Invalid request."},403);
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type")??""))return reply({error:"JSON required."},415);
 let body:unknown;
 try{
  const reader=request.body?.getReader();if(!reader)return reply({error:"Invalid request."},400);
  const chunks:Uint8Array[]=[];let size=0;
  while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>2048){await reader.cancel();return reply({error:"Request too large."},413);}chunks.push(next.value);}
  body=JSON.parse(Buffer.concat(chunks).toString("utf8"));
 }catch{return reply({error:"Invalid request."},400);}
 if(!body||typeof body!=="object"||Array.isArray(body))return reply({error:"Invalid request."},400);
 const input=body as Record<string,unknown>;
 if(input.action==="signout"&&Object.keys(input).length===1){
  await signOutMerchant(c,request.cookies.get(merchantSessionCookie)?.value);
  const response=reply({ok:true});response.cookies.set(merchantSessionCookie,"",{...merchantCookieOptions,maxAge:0});return response;
 }
 if(input.action!=="signin"||Object.keys(input).length!==3||typeof input.email!=="string"||input.email.length>254||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)||typeof input.password!=="string"||!input.password.length||input.password.length>256)return reply({error:"Enter a valid email and password."},400);
 try{
  const session=await signInMerchant(c,input.email,input.password);
  const response=reply({ok:true});
  response.cookies.set(merchantSessionCookie,session.token,{...merchantCookieOptions,maxAge:session.maxAge});
  return response;
 }catch(error){return failure(error);}
}
