import "server-only";
import { timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
function equal(a:string,b:string){const aa=Buffer.from(a),bb=Buffer.from(b);return aa.length===bb.length&&timingSafeEqual(aa,bb);}
export async function isRlgAdmin(){
 const secret=process.env.RLG_ADMIN_PASSWORD;
 if(!secret||secret.length<24)return false;
 const auth=(await headers()).get("authorization")||"";
 if(!auth.startsWith("Basic "))return false;
 try{const decoded=Buffer.from(auth.slice(6),"base64").toString("utf8");const i=decoded.indexOf(":");return i>=0&&equal(decoded.slice(0,i),"admin")&&equal(decoded.slice(i+1),secret);}catch{return false;}
}
export function adminDenied(){return new Response("Administrator authentication required",{status:401,headers:{"WWW-Authenticate":'Basic realm="RLG Pilot Administration"',"Cache-Control":"no-store"}});}
export async function rlgAdminRows<T>(table:string,query:string):Promise<T[]>{
 const url=process.env.SUPABASE_URL,secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!secret)throw new Error("Database not configured");
 if(!/^[a-z_]+$/.test(table))throw new Error("Invalid table");
 const response=await fetch(url.replace(/\/$/,"")+"/rest/v1/"+table+"?"+query,{
  headers:{apikey:secret,Authorization:"Bearer "+secret},cache:"no-store"});
 if(!response.ok)throw new Error("Administrative database query failed");
 return response.json() as Promise<T[]>;
}
