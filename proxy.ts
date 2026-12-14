import { NextRequest, NextResponse } from "next/server";
function constantTimeEqual(a:string,b:string){
 const length=Math.max(a.length,b.length);
 let diff=a.length^b.length;
 for(let i=0;i<length;i++)diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);
 return diff===0;
}
export function proxy(request:NextRequest){
 const password=process.env.RLG_ADMIN_PASSWORD;
 const challenge=()=>new NextResponse("Administrator authentication required",{status:401,headers:{"WWW-Authenticate":'Basic realm="RLG Pilot Administration"',"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
 if(!password||password.length<24)return challenge();
 const auth=request.headers.get("authorization")||"";
 if(!auth.startsWith("Basic "))return challenge();
 try{
  const data=atob(auth.slice(6));
  const split=data.indexOf(":");
  if(split<0||!constantTimeEqual(data.slice(0,split),"admin")||!constantTimeEqual(data.slice(split+1),password))return challenge();
 }catch{return challenge();}
 return NextResponse.next();
}
export const config={matcher:["/internal/:path*"]};
