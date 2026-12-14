import "server-only";
import {calculateConnectCommission} from "@/lib/rlgCommission";
export function stripeSandboxConfig(){
 if(process.env.RLG_ENABLE_TEST_CHECKOUT!=="true")throw Error("Stripe sale checkout disabled");
 const key=process.env.STRIPE_TEST_SECRET_KEY, url=process.env.SUPABASE_URL, service=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!key?.startsWith("sk_test_")||!url||!service)throw Error("Stripe test-only configuration required");
 const testRef=process.env.RLG_TEST_SUPABASE_REF;
 const productionRef=process.env.RLG_PRODUCTION_SUPABASE_REF;
 if(process.env.RLG_ENVIRONMENT!=="test"||!testRef||!productionRef||testRef===productionRef||!/^[a-z0-9]{20}$/.test(testRef)||!/^[a-z0-9]{20}$/.test(productionRef)||new URL(url).hostname!==testRef+".supabase.co")throw Error("Dedicated Rider Local Guide test database is required");
 return {key,url:url.replace(/\/$/,""),service};
}
export type CheckoutProposal={transactionId:string;businessName:string;description:string;amountCents:number;currency:"usd";commissionBps:number;agreementVersion:string;agreementAcceptedAt:string;connectedAccountId:string;checkoutKey:string};
export function validateCheckout(p:CheckoutProposal) {
 if(!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(p.transactionId))throw Error("Transaction identifier missing");
 if(p.description.length>200||!p.description.trim()||!p.businessName.trim()||p.businessName.length>120)throw Error("Invalid sale description");
 if(!/^[a-zA-Z0-9:_-]{8,150}$/.test(p.checkoutKey))throw Error("Invalid checkout identity");
 return calculateConnectCommission({grossCents:p.amountCents,commissionBps:p.commissionBps,currency:p.currency,agreementVersion:p.agreementVersion,agreementAcceptedAt:p.agreementAcceptedAt,connectedAccountId:p.connectedAccountId});
}
export async function stripeTestRequest(path:string,parameters:URLSearchParams,idempotencyKey:string){
 const {key}=stripeSandboxConfig();
 const r=await fetch("https://api.stripe.com/v1/"+path,{method:"POST",cache:"no-store",
 headers:{Authorization:"Bearer "+key,"Content-Type":"application/x-www-form-urlencoded","Idempotency-Key":idempotencyKey},
 body:parameters.toString()});
 const data=await r.json() as Record<string,unknown>;
 if(!r.ok)throw Error("Stripe test operation failed: "+String((data.error as {code?:string}|undefined)?.code||r.status));
 return data;
}
