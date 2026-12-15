import { cookies } from "next/headers";
export const runtime="nodejs";
type RequestBody={action?:string;email?:string;token?:string};
function base(){
 const url=process.env.SUPABASE_URL?.replace(/\/$/,"");
 const anon=process.env.SUPABASE_ANON_KEY;
 if(!url||!anon)throw Error("Auth configuration unavailable");
 return {url,anon};
}
export async function POST(req:Request){
 let body:RequestBody;
 try{body=await req.json();if(!body||typeof body!=="object")throw Error();}catch{return Response.json({error:"Invalid input"},{status:400});}
 if(body.action==="signout"){
  (await cookies()).delete("rlg_ambassador_access");
  return Response.json({ok:true});
 }
 const email=typeof body.email==="string"?body.email.trim().toLowerCase():"";
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return Response.json({error:"Enter a valid email"},{status:400});
 try{
  const {url,anon}=base();
  if(body.action==="request"){
   const result=await fetch(url+"/auth/v1/otp",{method:"POST",cache:"no-store",headers:{apikey:anon,"Content-Type":"application/json"},body:JSON.stringify({email,create_user:false})});
   if(!result.ok && result.status===429)return Response.json({error:"Try again later"},{status:429});
   // Do not disclose whether a driver's email is registered.
   return Response.json({ok:true,message:"If the account exists, a code has been sent."});
  }
  if(body.action==="verify" && typeof body.token==="string" && /^\d{6,8}$/.test(body.token)){
   const result=await fetch(url+"/auth/v1/verify",{method:"POST",cache:"no-store",headers:{apikey:anon,"Content-Type":"application/json"},body:JSON.stringify({type:"email",email,token:body.token})});
   if(!result.ok)return Response.json({error:"Code invalid or expired"},{status:401});
   const session=await result.json() as {access_token?:string;expires_in?:number;user?:{email?:string;email_confirmed_at?:string}};
   if(!session.access_token||session.user?.email?.toLowerCase()!==email||!session.user.email_confirmed_at)return Response.json({error:"Verified email required"},{status:401});
   (await cookies()).set("rlg_ambassador_access",session.access_token,{httpOnly:true,secure:true,sameSite:"lax",path:"/",maxAge:Math.min(session.expires_in??3600,3600)});
   return Response.json({ok:true});
  }
  return Response.json({error:"Invalid authentication action"},{status:400});
 }catch{return Response.json({error:"Authentication temporarily unavailable"},{status:503});}
}
