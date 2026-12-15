import "server-only";
import { cookies } from "next/headers";

type AuthUser = { id:string; email?:string; email_confirmed_at?:string | null };
function config() {
 const url=process.env.SUPABASE_URL?.replace(/\/$/,"");
 const anon=process.env.SUPABASE_ANON_KEY;
 const service=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url || !anon || !service) throw new Error("Supabase Auth is not configured");
 return {url,anon,service};
}
export async function verifiedDriverUser():Promise<AuthUser|null> {
 const token=(await cookies()).get("rlg_ambassador_access")?.value;
 if(!token) return null;
 const {url,anon}=config();
 const res=await fetch(url+"/auth/v1/user",{headers:{apikey:anon,Authorization:"Bearer "+token},cache:"no-store"});
 if(!res.ok)return null;
 const user=await res.json() as AuthUser;
 if(!user.id || !user.email || !user.email_confirmed_at)return null;
 return user;
}
export async function rlgService<T>(tableOrRpc:string, options:{method?:"GET"|"POST";query?:string;body?:unknown}={}):Promise<T>{
 const {url,service}=config();
 if(!/^(?:[a-z_]+|rpc\/[a-z_]+)$/.test(tableOrRpc))throw new Error("Invalid database resource");
 const res=await fetch(url+"/rest/v1/"+tableOrRpc+(options.query?"?"+options.query:""),{
  method:options.method??"GET",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},
  body:options.body===undefined?undefined:JSON.stringify(options.body),cache:"no-store"});
 if(!res.ok)throw new Error("Database operation rejected");
 return await res.json() as T;
}
export function unauthorized(){return Response.json({error:"Authenticated driver account required"},{status:401,headers:{"Cache-Control":"no-store"}});}
