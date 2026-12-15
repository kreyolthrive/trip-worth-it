import { createHmac, randomBytes } from "node:crypto";
export const runtime = "nodejs";
const categories = new Set(["Food & Restaurants","Beauty/Barber","Auto/Mechanic","Tax/Legal","Care & Recovery","Events/Attractions","Shopping","Other"]);
function clean(v: unknown, max: number) { return typeof v === "string" ? v.trim().slice(0,max) : ""; }
function answer(v: unknown) { return v === true ? true : v === false ? false : null; }
export async function POST(request: Request) {
 const type = request.headers.get("content-type") || "";
 if (!type.includes("application/json")) return Response.json({error:"JSON required"},{status:415});
 const length = Number(request.headers.get("content-length") || 0);
 if (!Number.isFinite(length) || length > 6000) return Response.json({error:"Feedback too large"},{status:413});
 let body: Record<string,unknown>;
 // Fetch Body has no safe stream byte limit: reject overlarge payloads after parsing too.
 try { body = await request.json(); if (!body || typeof body !== "object" || Array.isArray(body)) throw Error(); }
 catch { return Response.json({error:"Invalid feedback"},{status:400}); }
 // Honeypot: avoid confirming to bots which field triggered rejection.
 if (JSON.stringify(body).length > 6000) return Response.json({error:"Feedback too large"},{status:413});
 if (body.website) return Response.json({ok:true});
 const rating = body.rating === null || body.rating === "" || body.rating === undefined ? null : Number(body.rating);
 if (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) return Response.json({error:"Rating must be 1–5"},{status:400});
 const category = clean(body.category,81);
 if (category && !categories.has(category)) return Response.json({error:"Choose a valid category"},{status:400});
 const requested = clean(body.requested_categories,501), improvement=clean(body.improvement,1001), comments=clean(body.comments,1001);
 if (requested.length > 500 || improvement.length > 1000 || comments.length > 1000) return Response.json({error:"Feedback too long"},{status:400});
 const useful=answer(body.useful), easy=answer(body.easy_to_use), relevant=answer(body.relevant);
 if ([useful,easy,relevant,rating].every(x=>x===null) && !requested && !improvement && !comments) return Response.json({error:"Please answer at least one question"},{status:400});
 const url=process.env.SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY, salt=process.env.FEEDBACK_ABUSE_SALT;
 if (!url || !key || !salt) return Response.json({error:"Feedback is temporarily unavailable"},{status:503});
 // Only use a provider-trusted client IP header after verifying proxy configuration.
 // A spoofable forwarding header is not sufficient for robust abuse prevention.
 const ip=process.env.FEEDBACK_TRUST_PROXY_IP === "true" ? (request.headers.get("x-real-ip") || "unknown") : "";
 const cookie=request.headers.get("cookie")?.split(";").map(part=>part.trim()).find(part=>/^rlg_feedback_visitor=[a-f0-9]{32}$/.test(part))?.split("=")[1];
 const visitor=cookie ?? randomBytes(16).toString("hex");
 const fingerprint=createHmac("sha256",salt).update(ip + ":" + visitor).digest("hex");
 try {
  const response=await fetch(url.replace(/\/$/,"")+"/rest/v1/rpc/rlg_submit_passenger_feedback",{
   method:"POST",cache:"no-store",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
   body:JSON.stringify({p_useful:useful,p_easy_to_use:easy,p_relevant:relevant,p_rating:rating,p_category:category||null,
    p_requested_categories:requested||null,p_improvement:improvement||null,p_comments:comments||null,
    p_driver_slug:clean(body.driver,80),p_campaign_code:clean(body.campaign,80),p_abuse_fingerprint:fingerprint})
  });
  if (!response.ok) return Response.json({error:"Unable to save feedback right now. Please try again later."},{status:503});
  return Response.json({ok:true},{headers:{"Set-Cookie":`rlg_feedback_visitor=${visitor}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=Lax`}});
 } catch { return Response.json({error:"Unable to save feedback right now"},{status:503}); }
}
