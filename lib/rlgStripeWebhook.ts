import { createHmac, timingSafeEqual, createHash } from "node:crypto";
export type StripeEvent={id:string;type:string;livemode:boolean;data:{object:Record<string,unknown>}};
export function verifyStripeTestEvent(payload:string, header:string|null, secret:string, now=Date.now()):StripeEvent {
 if(!secret.startsWith("whsec_")||!header)throw Error("Stripe signature configuration is missing");
 const parts=header.split(",").map(x=>x.trim().split("="));
 const time=parts.find(([key])=>key==="t")?.[1]||"";
 const signatures=parts.filter(([key])=>key==="v1").map(([,value])=>value);
 const seconds=Number(time);
 if(!/^\d{10,13}$/.test(time)||!Number.isSafeInteger(seconds)||Math.abs(now-seconds*1000)>300000||signatures.length===0)throw Error("Expired or malformed webhook signature");
 const digest=createHmac("sha256",secret).update(time+"."+payload).digest("hex");
 const expected=Buffer.from(digest,"hex");
 if(!signatures.some(sig=>/^[a-f0-9]{64}$/i.test(sig) && timingSafeEqual(Buffer.from(sig,"hex"),expected)))throw Error("Invalid Stripe signature");
 const event=JSON.parse(payload) as StripeEvent;
 if(!event.id?.startsWith("evt_")||!event.data?.object||!event.type||event.livemode!==false)throw Error("Stripe test-only event required");
 return event;
}
export function hashStripePayload(payload:string){return createHash("sha256").update(payload).digest("hex");}
export function stripeObjectId(value:unknown,prefix:string):string {
 if(typeof value!=="string"||!new RegExp("^"+prefix+"_[A-Za-z0-9]+$").test(value))throw Error("Invalid Stripe provider identifier");
 return value;
}
