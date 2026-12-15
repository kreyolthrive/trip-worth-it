import {isRlgAdmin,adminDenied} from "@/lib/rlgAdmin";
import {rlgService} from "@/lib/rlgDriverAuth";
import {stripeSandboxConfig,stripeTestRequest} from "@/lib/rlgStripeSandbox";
import {stripeObjectId} from "@/lib/rlgStripeWebhook";
export const runtime="nodejs";
type Merchant={business_id:string;stripe_account_id:string|null;onboarding_status:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/**
 * Issues a Stripe-hosted test onboarding link only for a previously associated merchant.
 * Does not create accounts, change Stripe production settings or turn on financial activation.
 */
export async function POST(request:Request){
 if(!await isRlgAdmin())return adminDenied();
 if(request.headers.get("origin")!==new URL(request.url).origin)return Response.json({error:"Invalid origin"},{status:403});
 if(!request.headers.get("content-type")?.includes("application/json"))return Response.json({error:"JSON required"},{status:415});
 try{stripeSandboxConfig();}catch{return Response.json({error:"Sandbox onboarding disabled"},{status:503});}
 let businessId:string;
 try{const body=await request.json() as {businessId?:unknown};businessId=String(body.businessId||"");if(!uuid.test(businessId))throw Error();}
 catch{return Response.json({error:"Invalid business identifier"},{status:400});}
 try{
  const merchants=await rlgService<Merchant[]>("rlg_merchant_accounts",{query:"select=business_id,stripe_account_id,onboarding_status&business_id=eq."+encodeURIComponent(businessId)+"&limit=1"});
  const merchant=merchants[0];
  if(!merchant?.stripe_account_id)return Response.json({error:"Merchant has no associated sandbox Connect account"},{status:409});
  const id=stripeObjectId(merchant.stripe_account_id,"acct");
  const cfg=stripeSandboxConfig();
  const provider=await fetch("https://api.stripe.com/v1/accounts/"+id,{headers:{Authorization:"Bearer "+cfg.key},cache:"no-store"});
  if(!provider.ok)throw Error("Connected account not accessible");
  const connected=await provider.json() as {id?:string;livemode?:boolean};
  if(connected.id!==id||connected.livemode!==false)throw Error("Only test connected accounts supported");
  const origin=new URL(request.url).origin;
  const accountLink=await stripeTestRequest("account_links",new URLSearchParams({
   account:id,type:"account_onboarding",
   refresh_url:origin+"/internal/ambassadors?onboarding=refresh",
   return_url:origin+"/internal/ambassadors?onboarding=return"
  }),"rlg:account_link:"+id+":"+crypto.randomUUID());
  if(typeof accountLink.url!=="string"||!accountLink.url.startsWith("https://connect.stripe.com/"))throw Error("Invalid Stripe onboarding URL");
  return Response.json({url:accountLink.url},{headers:{"Cache-Control":"no-store"}});
 }catch{return Response.json({error:"Unable to create test-only onboarding link"},{status:503});}
}
