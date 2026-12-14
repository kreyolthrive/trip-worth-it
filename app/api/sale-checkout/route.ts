import { rlgService } from "@/lib/rlgDriverAuth";
import { stripeSandboxConfig,stripeTestRequest,validateCheckout,type CheckoutProposal } from "@/lib/rlgStripeSandbox";
import { stripeObjectId } from "@/lib/rlgStripeWebhook";
export const runtime="nodejs";
type ReservationRow={transaction_id:string;business_name:string;description:string;amount_cents:number;currency:"usd";commission_bps:number;agreement_version:string;agreement_accepted_at:string;connected_account_id:string;checkout_key:string;existing_session_id:string|null};
function json(body:unknown,status=200){return Response.json(body,{status,headers:{"Cache-Control":"no-store"}});}
async function stripeGet(path:string){
 const {key}=stripeSandboxConfig();
 const result=await fetch("https://api.stripe.com/v1/"+path,{headers:{Authorization:"Bearer "+key},cache:"no-store"});
 if(!result.ok)throw Error("Stripe sandbox lookup failed");
 return result.json() as Promise<Record<string,unknown>>;
}
export async function POST(request:Request){
 try{stripeSandboxConfig();}catch{return json({error:"Test checkout is disabled"},503);}
 if(request.headers.get("origin")!==new URL(request.url).origin)return json({error:"Cross-origin checkout prohibited"},403);
 if(!request.headers.get("content-type")?.includes("application/json"))return json({error:"JSON request required"},415);
 let body:Record<string,unknown>;
 try{body=await request.json();if(!body||typeof body!=="object"||Array.isArray(body))throw Error();}
 catch{return json({error:"Invalid checkout request"},400);}
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
 if(typeof body.referralToken!=="string"||!uuid.test(body.referralToken)||typeof body.offerId!=="string"||!uuid.test(body.offerId))return json({error:"A valid offer and referral are required"},400);
 try{
  const rows=await rlgService<ReservationRow[]>("rpc/rlg_reserve_sale_checkout",{method:"POST",body:{p_referral_token:body.referralToken,p_offer_id:body.offerId}});
  const row=rows[0];if(!row)throw Error("Reservation missing");
  const snapshot:CheckoutProposal={transactionId:row.transaction_id,businessName:row.business_name,description:row.description,amountCents:Number(row.amount_cents),currency:row.currency,commissionBps:Number(row.commission_bps),agreementVersion:row.agreement_version,agreementAcceptedAt:row.agreement_accepted_at,connectedAccountId:row.connected_account_id,checkoutKey:row.checkout_key};
  const accounting=validateCheckout(snapshot);
  const merchant=await stripeGet("accounts/"+stripeObjectId(row.connected_account_id,"acct"));
  const capabilities=merchant.capabilities as Record<string,string>|undefined;
  if(merchant.charges_enabled!==true||merchant.payouts_enabled!==true||capabilities?.card_payments!=="active"||capabilities?.transfers!=="active")return json({error:"Business payment onboarding is incomplete"},409);
  const existing=row.existing_session_id;
  if(existing){
   const session=await stripeGet("checkout/sessions/"+stripeObjectId(existing,"cs"));
   if(session.livemode!==false||session.client_reference_id!==row.transaction_id)throw Error("Stored session identity mismatch");
   return json({checkoutUrl:session.url,sessionId:session.id,existing:true});
  }
  const origin=new URL(request.url).origin;
  const form=new URLSearchParams({
   mode:"payment",
   "payment_method_types[0]":"card",
   "client_reference_id":row.transaction_id,
   "line_items[0][price_data][currency]":"usd",
   "line_items[0][price_data][unit_amount]":String(accounting.grossCents),
   "line_items[0][price_data][product_data][name]":row.business_name,
   "line_items[0][price_data][product_data][description]":row.description,
   "line_items[0][quantity]":"1",
   "payment_intent_data[application_fee_amount]":String(accounting.platformCommissionCents),
   "payment_intent_data[transfer_data][destination]":row.connected_account_id,
   "payment_intent_data[metadata][rlg_transaction_id]":row.transaction_id,
   "metadata[rlg_transaction_id]":row.transaction_id,
   success_url:origin+"/miami?checkout=success&session_id={CHECKOUT_SESSION_ID}",
   cancel_url:origin+"/miami?checkout=cancelled"
  });
  const session=await stripeTestRequest("checkout/sessions",form,row.checkout_key);
  const sessionId=stripeObjectId(session.id,"cs");
  if(session.livemode!==false||!sessionId.startsWith("cs_test_")||typeof session.url!=="string"||!session.url.startsWith("https://checkout.stripe.com/"))throw Error("Test Checkout Session response invalid");
  await rlgService<string>("rpc/rlg_record_sale_checkout_session",{method:"POST",body:{p_transaction_id:row.transaction_id,p_checkout_session_id:sessionId,p_connected_account_id:row.connected_account_id}});
  return json({checkoutUrl:session.url,sessionId,existing:false},201);
 }catch{return json({error:"Checkout unavailable: business terms, offer, referral or test provider requirements not met"},409);}
}
