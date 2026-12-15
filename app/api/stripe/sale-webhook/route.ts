import {verifyStripeTestEvent,hashStripePayload,stripeObjectId} from "@/lib/rlgStripeWebhook";
import {stripeSandboxConfig} from "@/lib/rlgStripeSandbox";
import {rlgService} from "@/lib/rlgDriverAuth";
export const runtime="nodejs";
function n(v:unknown){if(typeof v!=="number"||!Number.isSafeInteger(v))throw Error("Invalid settlement amount");return v;}
async function stripeGet(path:string,key:string){
 const response=await fetch("https://api.stripe.com/v1/"+path,{headers:{Authorization:"Bearer "+key},cache:"no-store"});
 if(!response.ok)throw Error("Stripe test lookup failed");
 const json=await response.json() as Record<string,unknown>;
 if(json.livemode!==false)throw Error("Live Stripe data prohibited");
 return json;
}
export async function POST(request:Request){
 let cfg;
 try{cfg=stripeSandboxConfig();if(!process.env.STRIPE_TEST_WEBHOOK_SECRET?.startsWith("whsec_"))throw Error("Webhook not configured");}
 catch{return Response.json({error:"Test webhook is disabled"},{status:503});}
 const payload=await request.text();
 if(Buffer.byteLength(payload)>100000)return Response.json({error:"Event too large"},{status:413});
 let event;
 try{event=verifyStripeTestEvent(payload,request.headers.get("stripe-signature"),process.env.STRIPE_TEST_WEBHOOK_SECRET!);}
 catch{return Response.json({error:"Invalid Stripe webhook signature"},{status:400});}
 if(!["payment_intent.succeeded","payment_intent.payment_failed","charge.refunded","charge.dispute.created"].includes(event.type))
 return Response.json({received:true,ignored:true});
 try{
  const object=event.data.object;
  const piId=event.type.startsWith("payment_intent.")?stripeObjectId(object.id,"pi"):
   event.type==="charge.refunded"?stripeObjectId(object.payment_intent,"pi"):null;
  const chargeId=event.type==="charge.refunded"?stripeObjectId(object.id,"ch"):
   event.type==="charge.dispute.created"?stripeObjectId(object.charge,"ch"):null;
  const charge=chargeId?await stripeGet("charges/"+chargeId,cfg.key):null;
  const paymentIntentId=piId||(charge?stripeObjectId(charge.payment_intent,"pi"):null);
  if(!paymentIntentId)throw Error("No payment intent");
  const payment=await stripeGet("payment_intents/"+paymentIntentId,cfg.key);
  const metadata=payment.metadata as Record<string,string>|undefined;
  const transactionId=metadata?.rlg_transaction_id;
  if(!transactionId||!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(transactionId))throw Error("Unattributed payment");
  const transfer=payment.transfer_data as Record<string,unknown>|undefined;
  const destination=stripeObjectId(transfer?.destination,"acct");
  const gross=n(payment.amount);
  const fee=n(payment.application_fee_amount);
  const refundCents=event.type==="charge.refunded"?n(charge?.amount_refunded):0;
  if(event.type==="payment_intent.succeeded"&&payment.status!=="succeeded")throw Error("Payment not verified");
  if(event.type==="charge.refunded"&&payment.status!=="succeeded")throw Error("Refund without settled payment");
  if(event.type==="charge.dispute.created"&&charge?.payment_intent!==paymentIntentId)throw Error("Dispute charge mismatch");
  if(event.type==="payment_intent.payment_failed"&&payment.status==="succeeded")return Response.json({received:true,ignored:true});
  const result=await rlgService<string>("rpc/rlg_apply_sale_stripe_webhook",{method:"POST",body:{
   p_event_id:event.id,p_event_type:event.type,p_object_id:stripeObjectId(object.id,event.type.startsWith("payment_intent.")?"pi":event.type==="charge.refunded"?"ch":"dp"),
   p_payload_sha256:hashStripePayload(payload),p_transaction_id:transactionId,
   p_payment_intent_id:paymentIntentId,p_charge_id:chargeId||(typeof payment.latest_charge==="string"?payment.latest_charge:null),
   p_gross_cents:gross,p_currency:payment.currency,p_destination:destination,p_application_fee_cents:fee,
   p_cumulative_refunded_cents:refundCents
  }});
  return Response.json({received:true,result});
 }catch{
  // 5xx permits Stripe to retry transient provider/database failures. Never mark as paid on errors.
  return Response.json({error:"Webhook reconciliation unavailable"},{status:503});
 }
}
