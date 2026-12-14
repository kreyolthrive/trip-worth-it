import { verifiedDriverUser,rlgService,unauthorized } from "@/lib/rlgDriverAuth";
export const runtime="nodejs";
type Enrollment={id:string;driver_id:string;status:string;agreement_version:string | null; joined_at:string};
type Reward={id:string;entry_type:string;amount_cents:number;currency:string;status:string;created_at:string;eligible_at:string|null;paid_at:string|null};
type Claim={id:string;status:string;source_event_key:string;created_at:string};
function noStore(body:unknown,status=200){return Response.json(body,{status,headers:{"Cache-Control":"no-store"}});}
export async function GET(){
 let user;
 try{user=await verifiedDriverUser();}catch{return noStore({error:"Authentication unavailable"},503);}
 if(!user)return unauthorized();
 try{
  const enrollments=await rlgService<Enrollment[]>("rlg_ambassador_enrollments",{query:"select=id,driver_id,status,agreement_version,joined_at&auth_user_id=eq."+encodeURIComponent(user.id)+"&limit=1"});
  const enrollment=enrollments[0];
  if(!enrollment)return noStore({enrolled:false,email:user.email});
  const [ledger,claims]=await Promise.all([
   rlgService<Reward[]>("rlg_driver_reward_ledger",{query:"select=id,entry_type,amount_cents,currency,status,created_at,eligible_at,paid_at&driver_id=eq."+encodeURIComponent(enrollment.driver_id)+"&order=created_at.desc&limit=200"}),
   rlgService<Claim[]>("rlg_ambassador_reward_claims",{query:"select=id,status,source_event_key,created_at&enrollment_id=eq."+encodeURIComponent(enrollment.id)+"&order=created_at.desc&limit=100"})
  ]);
  const sum=(states:string[])=>ledger.filter(r=>states.includes(r.status)).reduce((n,r)=>n+r.amount_cents,0);
  return noStore({enrolled:true,status:enrollment.status,agreementVersion:enrollment.agreement_version,balances:{pendingCents:sum(["pending"]),approvedCents:sum(["payable","scheduled"]),paidCents:sum(["paid"])},ledger,claims});
 }catch{return noStore({error:"Unable to load ambassador account"},503);}
}
export async function POST(req:Request){
 let user;
 try{user=await verifiedDriverUser();}catch{return noStore({error:"Authentication unavailable"},503);}
 if(!user)return unauthorized();
 let body:{acceptTerms?:boolean};
 try{body=await req.json();if(!body || typeof body!=="object" || Array.isArray(body))throw Error();}catch{return noStore({error:"Invalid request"},400);}
 const agreement=process.env.RLG_AMBASSADOR_TERMS_VERSION;
 const publishedTerms=process.env.RLG_AMBASSADOR_TERMS_URL;
 if(body.acceptTerms!==true||!agreement||!publishedTerms?.startsWith("https://"))return noStore({error:"Current terms must be presented and accepted"},400);
 try{
  const id=await rlgService<string>("rpc/rlg_enroll_authenticated_driver",{method:"POST",body:{p_user_id:user.id,p_verified_email:user.email,p_agreement_version:agreement}});
  return noStore({ok:true,enrollmentId:id,status:"pending"},201);
 }catch{return noStore({error:"Driver enrollment unavailable or not eligible"},403);}
}
