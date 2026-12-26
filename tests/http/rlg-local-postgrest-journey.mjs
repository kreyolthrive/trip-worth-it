#!/usr/bin/env node
// Real local-only HTTP verification against disposable PostgREST and Next.js.
// No Supabase cloud endpoint, payments, production data or real riders.
import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { waitForReportWindow } from "./rlg-report-clock.mjs";
import { issueDriverInvitation, utcWeek } from "../../lib/rlgFeedbackAuthority.ts";
import { IMPACT_FIELDS, parseQaImpactRows } from "../../lib/rlgPilotImpact.ts";
import { summarizeQaFeedback } from "../../lib/rlgPilotFeedback.ts";

const { RLG_LOCAL_APP_BASE:app, RLG_LOCAL_API_BASE:api, RLG_LOCAL_JWT:jwt,
  RLG_LOCAL_QA_RUN_ID:runId } = process.env;
function stop(message) { throw new Error("[QA HTTP] " + message); }
if (!app?.startsWith("http://127.0.0.1:") || !api?.startsWith("http://127.0.0.1:") ||
 !jwt || !runId) stop("Requires loopback Next.js, PostgREST, QA JWT and run identifier");
const headers={apikey:jwt,Authorization:"Bearer "+jwt,"Content-Type":"application/json"};
const driverA="11111111-1111-4111-8111-111111111111";
const driverB="22222222-2222-4222-8222-222222222222";
const business="the-compere-touch";
const cookieName="rlg_verified_placement";
const feedbackKey=process.env.RLG_FEEDBACK_DRIVER_QA_KEY;
if (!feedbackKey || feedbackKey.length<48 || feedbackKey===jwt) stop("Separate disposable driver invitation key required");
const token=randomBytes(32).toString("base64url");
const hash=createHash("sha256").update(token).digest("hex");

async function rest(path, init={}) {
 const res=await fetch(api+path,{...init,headers:{...headers,...init.headers},redirect:"manual"});
 let data;
 const body=await res.text();
 try {data=JSON.parse(body);} catch {data=body;}
 if (!res.ok) stop("PostgREST "+path.split("?")[0]+" failed HTTP "+res.status+" "+String(body).slice(0,220));
 return data;
}
async function rpc(action, placementId, driverId, tokenHash=null) {
 return rest("/rpc/rlg_admin_qa_placement",{method:"POST",body:JSON.stringify({
  p_request_key:randomUUID(),p_action:action,p_placement_id:placementId,
  p_driver_id:driverId,p_token_hash:tokenHash,
  p_campaign_code:action==="issue"?"miami_qa":null,
  p_vehicle_reference:action==="revoke"?null:"qa-car-"+action,
  p_actor:"local-qa-operator",p_approval_reference:"LOCAL-HTTP-E2E"
 })});
}
async function browser(path, cookie=""){
 return fetch(app+path,{redirect:"manual",headers:cookie?{Cookie:cookie}:{},cache:"no-store"});
}
const passengerInput={kind:"passenger",businessSlug:null,answers:{newDiscovery:"yes",visitIntent:"yes",usefulness:"very",returnIntent:"yes"}};
const driverInput={kind:"driver",businessSlug:null,answers:{noticedScans:"occasionally",voluntaryInterest:"yes",displayPracticality:"very",continueDisplay:"yes",observedCard:"a"}};
function invite(placementId,assignmentId,driverId){
 const now=Date.now();
 return issueDriverInvitation({audience:"rlg-driver-weekly-qa",placementId,assignmentId,driverId,campaignCode:"miami_qa",week:utcWeek(now),expiresAt:now+600000},feedbackKey);
}
function feedback(input,{cookie="",invitation="",origin=app}={}){
 return fetch(app+"/api/pilot-feedback",{method:"POST",redirect:"manual",headers:{
  "Content-Type":"application/json",Origin:origin,...(cookie?{Cookie:cookie}:{}),
  ...(invitation?{Authorization:"Bearer "+invitation}:{})
 },body:JSON.stringify(input)});
}
async function feedbackRows(){
 return rest("/rlg_pilot_feedback?select=*&test_run_id=eq."+encodeURIComponent(runId));
}
function deniedWrite(res,label){
 assert([400,401,403,409,422].includes(res.status),label+" must be rejected; HTTP "+res.status);
 console.log("[QA HTTP] PASS "+label+" HTTP "+res.status);
}
async function rawFeedback(record){
 return fetch(api+"/rlg_pilot_feedback",{method:"POST",headers:{...headers,Prefer:"return=minimal"},body:JSON.stringify(record)});
}
async function businessFeedbackRows(){
 return rest("/rlg_discovery_feedback_qa?select=business_slug,novelty,intent&test_run_id=eq."+encodeURIComponent(runId)+"&order=created_at.asc");
}
async function events(){
 return rest("/rlg_placement_events?select=placement_id,assignment_id,driver_id,event_type,business_slug,is_qa,test_run_id&test_run_id=eq."+encodeURIComponent(runId));
}
function status(res,expected,label){
 assert.equal(res.status,expected,label+" HTTP status");
 console.log("[QA HTTP] PASS "+label+" HTTP "+expected);
}
function signedCookie(res){
 const raw=res.headers.get("set-cookie")||"";
 assert.match(raw,new RegExp(cookieName+"="));
 assert.match(raw,/httponly/i);assert.match(raw,/secure/i);assert.match(raw,/samesite=lax/i);
 return raw.split(";")[0];
}
function redirectTo(res,path){
 assert.equal(new URL(res.headers.get("location"),app).pathname,path);
}
function validateEventSet(rows,placementId,assignmentId,clicks,scans){
 assert.equal(rows.filter(e=>e.placement_id===placementId&&e.assignment_id===assignmentId&&e.event_type==="business_action_click").length,clicks,
   "persisted QA business clicks for expected placement/assignment");
 assert.equal(rows.filter(e=>e.placement_id===placementId&&e.assignment_id===assignmentId&&e.event_type==="raw_scan").length,scans,
   "persisted QA scans for expected placement/assignment");
 assert(rows.every(e=>e.is_qa===true&&e.test_run_id===runId));
 assert(rows.every(e=>[driverA,driverB].includes(e.driver_id)));
}
try{
 const denied=await fetch(api+"/rlg_vehicle_placements?select=id");
 assert([401,403].includes(denied.status),"Anonymous access must be blocked");
 console.log("[QA HTTP] PASS anonymous placement reads denied");
 // Operations page is protected by the same real /internal HTTP boundary.
 const opsUrl=app+"/internal/pilot-operations";
 const feedbackReportUrl=app+"/internal/discovery-feedback";
 const impactUrl=app+"/internal/merchant-impact?business="+encodeURIComponent(business);
 const impactCsvUrl=app+"/internal/api/merchant-impact?business="+encodeURIComponent(business);
 status(await fetch(impactUrl,{redirect:"manual"}),401,"anonymous merchant dashboard denied");
 status(await fetch(impactCsvUrl,{redirect:"manual"}),401,"anonymous merchant export denied");
 status(await fetch(feedbackReportUrl,{redirect:"manual"}),401,"anonymous feedback report denied");
 status(await fetch(app+"/internal/pilot-impact",{redirect:"manual"}),401,"anonymous pilot evidence overview denied");
 const forbidden=await fetch(opsUrl,{redirect:"manual"});
 status(forbidden,401,"anonymous pilot operations denied");
 const wrong=await fetch(opsUrl,{redirect:"manual",headers:{
  Authorization:"Basic "+Buffer.from(process.env.RLG_LOCAL_INTERNAL_USER+":incorrect").toString("base64")
 }});
 status(wrong,401,"wrong operator credentials denied");
 const ops=async()=>fetch(opsUrl,{redirect:"manual",headers:{
  Authorization:"Basic "+Buffer.from(process.env.RLG_LOCAL_INTERNAL_USER+":"+process.env.RLG_LOCAL_INTERNAL_PASS).toString("base64")
 },cache:"no-store"});
 const emptyOps=await ops();
 status(emptyOps,200,"authorized founding pilot operations");
 const emptyOpsHtml=await emptyOps.text();
 assert(emptyOpsHtml.includes("Founding Pilot Operations"),"internal operations heading is present");
 assert(emptyOpsHtml.includes("Business application review queue"),"private review queue is visible");
 assert(!emptyOpsHtml.includes("Local QA Reviewer"),"owner contact must not render");
 console.log("[QA HTTP] PASS initial restricted operations workspace");

 const passengerEntry=await browser("/miami");
 status(passengerEntry,307,"plain Miami route redirects to discovery");
 redirectTo(passengerEntry,"/discover");
 const legacyEntry=await browser("/d/legacy-driver?driver=forged");
 status(legacyEntry,303,"legacy preview QR navigates to discovery without attribution");
 redirectTo(legacyEntry,"/discover");
 assert.equal(legacyEntry.headers.get("set-cookie"),null);
 assert.equal(await events().then(rows=>rows.length),0,"navigation alone does not generate verified placement events");
 const explicitDirectory=await browser("/miami?view=all");
 status(explicitDirectory,200,"explicit full directory remains available");
 assert((await explicitDirectory.text()).includes("Browse by Category"));
 const missing=await browser("/p/invalid-qr-token");
 status(missing,404,"invalid QR rejected");
 const unknown=await browser("/go/__not-a-real-listing__");
 status(unknown,404,"unknown business rejected");

 // An application is only a private lead. It cannot become an approved listing.
 const submitted=await fetch(app+"/api/business-intake",{
  method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({
   businessName:"QA synthetic listing",
   ownerName:"Local QA Reviewer",email:"synthetic-only@example.test",
   category:"Care & Recovery",description:"Disposable QA application only.",
   website:"https://example.test/qa",addressOrServiceArea:"Miami-Dade",
   preferredCta:"Visit Website",consent:true
  }),redirect:"manual"
 });
 status(submitted,202,"synthetic public merchant application accepted");
 const acknowledgement=await submitted.json();
 assert.deepEqual(acknowledgement,{ok:true,status:"received_for_review"},
   "intake must not return applicant contact details or promise approval");
 const intakeRows=await rest("/business_intake_leads?select=id,business_name,status,consent_to_feature&business_name=eq.QA%20synthetic%20listing");
 assert.equal(intakeRows.length,1,"exactly one synthetic application stored");
 assert.equal(intakeRows[0].status,"new","intake status remains pending");
 assert.equal(intakeRows[0].consent_to_feature,true,"synthetic consent persisted");
 const intakePost=async(name)=>fetch(app+"/api/business-intake",{
  method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({
   businessName:name,ownerName:"Local QA Reviewer",
   email:"synthetic-only@example.test",category:"Care & Recovery",
   description:"Disposable QA intake abuse protection test only.",
   preferredCta:"Visit Website",consent:true
  })
 });
 const repeat=await intakePost("  qa SYNTHETIC listing  ");
 status(repeat,202,"normalized duplicate intake safely acknowledged");
 assert.deepEqual(await repeat.json(),acknowledgement,"duplicate must have indistinguishable response");
 const duplicateRows=await rest("/business_intake_leads?select=id&business_name=eq.QA%20synthetic%20listing");
 assert.equal(duplicateRows.length,1,"normalized duplicate may not create another application");
 const second=await intakePost("QA second independent location");
 status(second,202,"second distinct application by same contact");
 const third=await intakePost("QA third independent location");
 status(third,202,"third distinct application by same contact");
 const fourth=await intakePost("QA fourth independent location");
 status(fourth,429,"fourth same-contact application rate-limited");
 assert.equal(fourth.headers.get("retry-after"),"3600");
 const overQuota=await rest("/business_intake_leads?select=id&business_name=eq.QA%20fourth%20independent%20location");
 assert.equal(overQuota.length,0,"rate-limited application must not be stored");
 const sameContactRows=await rest("/business_intake_leads?select=id&email=eq.synthetic-only%40example.test");
 assert.equal(sameContactRows.length,3,"quota and duplicate guard preserve exactly three records");
 console.log("[QA HTTP] PASS normalized dedupe and durable contact quota");
 const pendingOps=await ops();
 status(pendingOps,200,"operations snapshot after intake");
 const pendingOpsHtml=await pendingOps.text();
 assert(pendingOpsHtml.includes("QA synthetic listing"),"pending application in operator queue");
 assert(pendingOpsHtml.includes("Not approved"),"intake does not imply publication");
 assert(!pendingOpsHtml.includes("synthetic-only@example.test"),"contact email not exposed");
 console.log("[QA HTTP] PASS pending application visible without private contact information");
 const notListedYet=await rest("/rlg_businesses?select=id&slug=eq."+business);
 assert.equal(notListedYet.length,0,"application must not create a directory listing");
 // Separate server-only manual curation step; this QA script impersonates an operator.
 await rest("/rlg_businesses",{method:"POST",body:JSON.stringify({
  id:"44444444-4444-4444-8444-444444444444",
  slug:business,business_name:intakeRows[0].business_name,
  category:"care",is_active:true,is_verified:false
 })});
 const listingRows=await rest("/rlg_businesses?select=id,business_name,slug&slug=eq."+business);
 assert.equal(listingRows.length,1,"expected one separately curated QA directory fixture");
 assert.equal(listingRows[0].business_name,intakeRows[0].business_name,
   "reviewed listing must match the submitted business name");
 assert.equal(listingRows[0].id,"44444444-4444-4444-8444-444444444444",
   "approval must refer to the expected synthetic QA listing");

 // Only an authorized QA reviewer can link an application to a vetted
 // directory fixture. A public submission never writes reviewed_business_id.
 const anonymousIntake=await fetch(api+"/business_intake_leads?select=id");
 assert([401,403].includes(anonymousIntake.status),
   "intake owner information must not be accessible anonymously");
 const operatorId="33333333-3333-4333-8333-333333333333";
 const otherId="55555555-5555-4555-8555-555555555555";
 const claim=(id=operatorId,expired=false)=>{
  const now=Math.floor(Date.now()/1000);
  const payload=Buffer.from(JSON.stringify({
   iss:"rlg-disposable-test-harness",aud:"rlg-local-review-qa",sub:id,
   iat:now,exp:expired?now-1:now+120
  })).toString("base64url");
  return payload+"."+createHmac("sha256",process.env.RLG_LOCAL_OPERATOR_ASSERTION_KEY).update(payload).digest("base64url");
 };
 await rest("/rlg_operator_memberships",{method:"POST",body:JSON.stringify([
  {operator_id:operatorId,role:"reviewer",active:true},
  {operator_id:otherId,role:"auditor",active:true}
 ])});
 const qaAssertion=claim();
 const reviewUrl=app+"/internal/api/business-reviews";
 const reviewCredentials="Basic "+Buffer.from(process.env.RLG_LOCAL_INTERNAL_USER+":"+process.env.RLG_LOCAL_INTERNAL_PASS).toString("base64");
 const reviewPayload={
  action:"review",applicationId:intakeRows[0].id,businessId:listingRows[0].id,
  reason:"Independent synthetic QA listing checked against submitted application"
 };
 const unauthReview=await fetch(reviewUrl,{method:"POST",headers:{
  "Content-Type":"application/json",Origin:app
 },body:JSON.stringify(reviewPayload)});
 status(unauthReview,401,"unauthenticated review forbidden");
 const crossOrigin=await fetch(reviewUrl,{method:"POST",headers:{
  "Content-Type":"application/json",Origin:"https://untrusted.invalid",
  Authorization:reviewCredentials,"x-rlg-qa-operator-assertion":qaAssertion
 },body:JSON.stringify(reviewPayload)});
 assert([403,404].includes(crossOrigin.status),
   "cross-origin reviewer action must be rejected by Next.js or by the route");
 const beforeReview=await rest("/business_intake_leads?select=status,reviewed_business_id&id=eq."+intakeRows[0].id);
 assert.equal(beforeReview.length,1,"synthetic applicant still exists after blocked cross-origin request");
 assert.equal(beforeReview[0].status,"new","cross-origin attempt cannot change review status");
 assert.equal(beforeReview[0].reviewed_business_id,null,"cross-origin attempt cannot link a business");
 const beforeAudit=await rest("/rlg_business_intake_review_audit?select=id&application_id=eq."+intakeRows[0].id);
 assert.equal(beforeAudit.length,0,"cross-origin request must leave no audit mutation");
 console.log("[QA HTTP] PASS cross-origin reviewer action denied and state unchanged HTTP "+crossOrigin.status);
 const tryIdentity=async(assertion)=>fetch(reviewUrl,{method:"POST",headers:{
  "Content-Type":"application/json",Origin:app,Authorization:reviewCredentials,
  "x-rlg-qa-operator-assertion":assertion
 },body:JSON.stringify(reviewPayload)});
 const forgedAssertion=await tryIdentity("forged.invalid");
 status(forgedAssertion,403,"forged operator assertion denied");
 const expired=await tryIdentity(claim(operatorId,true));
 status(expired,403,"expired operator assertion denied");
 const wrongRole=await tryIdentity(claim(otherId));
 status(wrongRole,403,"auditor cannot review");
 await rest("/rlg_operator_memberships?operator_id=eq."+operatorId,{method:"PATCH",
  body:JSON.stringify({active:false})});
 const revoked=await tryIdentity(qaAssertion);
 status(revoked,403,"revoked operator membership denied");
 await rest("/rlg_operator_memberships?operator_id=eq."+operatorId,{method:"PATCH",
  body:JSON.stringify({active:true})});
 const beforeIdentityAudit=await rest("/rlg_business_intake_review_audit?select=id&application_id=eq."+intakeRows[0].id);
 assert.equal(beforeIdentityAudit.length,0,"failed identity checks must not create audit rows");
 console.log("[QA HTTP] PASS signed QA operator identity, wrong role and revocation checks");
 const linked=await fetch(reviewUrl,{method:"POST",headers:{
  "Content-Type":"application/json",Origin:app,Authorization:reviewCredentials,
  "x-rlg-qa-operator-assertion":qaAssertion
 },body:JSON.stringify(reviewPayload)});
 status(linked,200,"authenticated QA reviewer links intake to curated listing");
 assert.deepEqual(await linked.json(),{ok:true,status:"reviewed"});
 const replay=await fetch(reviewUrl,{method:"POST",headers:{
  "Content-Type":"application/json",Origin:app,Authorization:reviewCredentials,
  "x-rlg-qa-operator-assertion":qaAssertion
 },body:JSON.stringify(reviewPayload)});
 status(replay,409,"replayed QA review forbidden");
 const audit=await rest("/rlg_business_intake_review_audit?select=application_id,old_status,new_status,reviewed_business_id,reviewed_by,reviewer_id&application_id=eq."+intakeRows[0].id);
 assert.equal(audit.length,1,"exactly one atomic reviewer audit row recorded");
 assert.equal(audit[0].old_status,"new");
 assert.equal(audit[0].new_status,"reviewed");
 assert.equal(audit[0].reviewed_business_id,listingRows[0].id);
 assert.equal(audit[0].reviewed_by,operatorId);
 assert.equal(audit[0].reviewer_id,operatorId);
 console.log("[QA HTTP] PASS audited and replay-safe QA reviewer action");

 // A different synthetic applicant can be rejected without creating a listing.
 const rejectedSubmission=await fetch(app+"/api/business-intake",{
  method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({
   businessName:"Rejected synthetic QA candidate",
   ownerName:"Local QA Reviewer",email:"rejected-qa@example.test",
   category:"Food & Restaurants",description:"Disposable rejection test.",
   preferredCta:"Visit Website",consent:true
  })
 });
 status(rejectedSubmission,202,"synthetic rejection candidate received");
 const rejectedRows=await rest("/business_intake_leads?select=id,status&business_name=eq.Rejected%20synthetic%20QA%20candidate");
 assert.equal(rejectedRows.length,1,"exactly one rejection candidate stored");
 const rejectedDecision=await fetch(reviewUrl,{method:"POST",headers:{
  "Content-Type":"application/json",Origin:app,Authorization:reviewCredentials,
  "x-rlg-qa-operator-assertion":qaAssertion
 },body:JSON.stringify({
  action:"reject",applicationId:rejectedRows[0].id,businessId:null,
  reason:"Synthetic candidate failed independent eligibility review"
 })});
 status(rejectedDecision,200,"private reviewer rejects unrelated synthetic application");
 assert.deepEqual(await rejectedDecision.json(),{ok:true,status:"rejected"});
 const rejectedAudit=await rest("/rlg_business_intake_review_audit?select=old_status,new_status,reviewed_business_id,reviewer_id&application_id=eq."+rejectedRows[0].id);
 assert.equal(rejectedAudit.length,1,"rejection decision was audited once");
 assert.equal(rejectedAudit[0].old_status,"new");
 assert.equal(rejectedAudit[0].new_status,"rejected");
 assert.equal(rejectedAudit[0].reviewed_business_id,null);
 assert.equal(rejectedAudit[0].reviewer_id,operatorId);
 const rejectedAfter=await rest("/business_intake_leads?select=status,reviewed_business_id&id=eq."+rejectedRows[0].id);
 assert.equal(rejectedAfter[0].status,"rejected");
 assert.equal(rejectedAfter[0].reviewed_business_id,null);
 const unauthorizedMerchant=await rest("/rlg_businesses?select=id&business_name=eq.Rejected%20synthetic%20QA%20candidate");
 assert.equal(unauthorizedMerchant.length,0,"rejected applicant cannot create a directory listing");
 console.log("[QA HTTP] PASS rejected candidate remains unpublished with exactly one audit entry");
 const reviewed=await rest("/business_intake_leads?select=id,status,reviewed_business_id&id=eq."+intakeRows[0].id);
 assert.equal(reviewed.length,1,"intake review record persisted");
 assert.equal(reviewed[0].status,"reviewed","intake review state recorded");
 assert.equal(reviewed[0].reviewed_business_id,listingRows[0].id,
   "reviewed intake linked to the exact approved listing identity");
 const pendingPublications=await rest("/rlg_public_verified_businesses?select=id&slug=eq."+business);
 assert.equal(pendingPublications.length,0,"application does not authorize publication");
 const pendingPage=await browser("/miami?view=all");
 status(pendingPage,200,"pending-approval passenger directory");
 const pendingHtml=await pendingPage.text();
 assert(!pendingHtml.includes("Currently approved pilot merchant"),
   "submission alone must not show approved merchant label");
 assert(pendingHtml.includes("Independent public listing"),
   "independent passenger discovery remains available");
 console.log("[QA HTTP] PASS intake stored as new, reviewed and linked without automatic merchant approval");

 // A separate privileged QA reviewer explicitly supplies approval evidence.
 // This is not a public review API; only disposable service-role PostgREST can
 // write evidence. The current approved-only view is authoritative.
 await rest("/rlg_business_verification_evidence",{
  method:"POST",body:JSON.stringify({
   business_id:"44444444-4444-4444-8444-444444444444",
   source_type:"other",source_reference:"LOCAL-HTTP-APPLICATION-REVIEW",
   evidence_summary:"Synthetic QA operator manually approved fixture",
   reviewed_by:"qa-test",status:"approved"
  })
 });
 const persistedReview=await rest("/rlg_business_verification_evidence?select=business_id,status,reviewed_by&business_id=eq."+listingRows[0].id);
 assert.equal(persistedReview.length,1,"one explicit synthetic review recorded");
 assert.equal(persistedReview[0].business_id,listingRows[0].id,"review links to the submitted business fixture");
 assert.equal(persistedReview[0].status,"approved","reviewer decision persisted");
 const published=await rest("/rlg_public_verified_businesses?select=id,slug&slug=eq."+business);
 assert.equal(published.length,1,"reviewed synthetic merchant must be published exactly once");
 const approvedOps=await ops();
 status(approvedOps,200,"operations snapshot after separate approval");
 const approvedOpsHtml=await approvedOps.text();
 assert(approvedOpsHtml.includes("Reviewed and published"),"approved count label visible");
 assert(approvedOpsHtml.includes("Approved listing"),"linked approved merchant reflected");
 assert(!approvedOpsHtml.includes("synthetic-only@example.test"),"owner email remains hidden");
 console.log("[QA HTTP] PASS reviewed merchant visible in restricted operations workspace");
 console.log("[QA HTTP] PASS separate reviewer evidence unlocks publication");

 // Passenger-facing publication: partner claims must follow the authoritative
 // latest-review view, while independent catalog discovery stays available.
 const approvedPage=await browser("/miami?view=all");
 status(approvedPage,200,"currently approved passenger directory");
 const approvedHtml=await approvedPage.text();
 assert(approvedHtml.includes("Currently approved pilot merchant"),
   "approved merchant must be labeled on passenger directory");
 assert(approvedHtml.includes("Independent public listing"),
   "unclaimed public discovery must remain available");
 console.log("[QA HTTP] PASS approved merchant label and independent discovery");
 const merchantToken=process.env.RLG_LOCAL_MERCHANT_TOKEN;
 const duplicateToken=process.env.RLG_LOCAL_MERCHANT_DUP_TOKEN;
 const revokedMerchantToken=process.env.RLG_LOCAL_MERCHANT_REVOKED_TOKEN;
 assert(merchantToken&&duplicateToken&&revokedMerchantToken,"synthetic invitations required");
 const checkin=(token,body={action:"inspect"},origin=app)=>fetch(app+"/api/merchant-check-in",{method:"POST",headers:{"Content-Type":"application/json",Origin:origin,Authorization:"Bearer "+token},body:JSON.stringify(body),redirect:"manual"});
 const merchantAnswers={mentions:3,visits:2,inquiries:null,satisfaction:4,continueIntent:"yes",subscribeIntent:"maybe"};
 const merchantSubmit={action:"submit",answers:merchantAnswers};
 status(await checkin(randomBytes(32).toString("base64url")),403,"unknown merchant invitation denied");
 status(await checkin(revokedMerchantToken),403,"revoked invitation denied");
 status(await checkin(merchantToken,{action:"inspect"},"https://invalid.example"),403,"cross-origin merchant check-in denied");
 status(await checkin(merchantToken,{...merchantSubmit,businessSlug:"another-business"}),400,"merchant scope injection denied");
 status(await checkin(merchantToken),200,"approved merchant invitation inspected");
 const simultaneousMerchant=await Promise.all([checkin(merchantToken,merchantSubmit),checkin(duplicateToken,merchantSubmit)]);
 assert.deepEqual(simultaneousMerchant.map(r=>r.status).sort(),[201,409],"exactly one weekly submission across invitations");
 status(await checkin(merchantToken,merchantSubmit),409,"duplicate merchant week denied");
 const merchantReportUrl=app+"/internal/merchant-check-ins?business="+business;
 const merchantCsvUrl=app+"/internal/api/merchant-check-ins?business="+business;
 assert.notEqual((await fetch(merchantCsvUrl,{redirect:"manual"})).status,200,"anonymous merchant CSV denied");
 const merchantReport=await fetch(merchantReportUrl,{headers:{Authorization:reviewCredentials},redirect:"manual"});
 status(merchantReport,200,"operator merchant weekly report");
 const merchantHtml=(await merchantReport.text()).replace(/<!--[^]*?-->/g,"");
 assert(merchantHtml.includes("Satisfaction: 4.0 / 5")&&merchantHtml.includes("1 yes")&&merchantHtml.includes("1 maybe"),"merchant survey separate denominators");
 const merchantExport=await fetch(merchantCsvUrl,{headers:{Authorization:reviewCredentials},redirect:"manual"});
 status(merchantExport,200,"operator merchant weekly CSV");
 const merchantCsv=await merchantExport.text();
 assert(merchantCsv.includes('"mentions","3","1"')&&merchantCsv.includes('"visits","2","1"')&&merchantCsv.includes('"inquiries","No answers","0"')&&!merchantCsv.includes(merchantToken)&&!merchantCsv.includes(runId),"merchant CSV keeps evidence distinct and excludes credentials");
 for(const table of ["rlg_merchant_checkin_grants_qa","rlg_merchant_checkins_qa"]){
  assert.notEqual((await fetch(api+"/"+table,{redirect:"manual"})).status,200,"anonymous merchant data denied");
 }
 console.log("[QA HTTP] PASS merchant grants, concurrency, separate counts, survey report and CSV");
 const issued=await rpc("issue",null,driverA,hash);
 assert(issued.placementId&&issued.assignmentId,"QA RPC did not return placement assignment");
 const placementId=issued.placementId, assignmentA=issued.assignmentId;
 console.log("[QA HTTP] PASS authorized PostgREST issue RPC");
 // Independently verify the issued row and assignment via the same REST API
 // consumed by the local app. Print only statuses and counts, never QR hashes.
 const placementRows = await rest("/rlg_vehicle_placements?select=id,status,metadata,campaign_code&token_hash=eq."+hash);
 const assignmentRows = await rest("/rlg_vehicle_assignments?select=id,status,driver_id,valid_from,valid_until&placement_id=eq."+placementId);
 const activeDriverRows = await rest("/drivers?select=id,status&id=eq."+driverA+"&status=eq.active");
 assert.equal(placementRows.length,1,"issued QR placement available through service-role REST");
 assert.equal(placementRows[0].id,placementId,"resolved placement ID matches issue RPC");
 assert.equal(placementRows[0].status,"active","issued placement active");
 assert.equal(placementRows[0].metadata?.qa_only,true,"QA-only metadata retained");
 assert.equal(assignmentRows.length,1,"issued assignment available through service-role REST");
 assert.equal(assignmentRows[0].id,assignmentA,"resolved assignment ID matches issue RPC");
 assert.equal(assignmentRows[0].status,"active","issued assignment active");
 assert.equal(assignmentRows[0].driver_id,driverA,"issued assignment driver identity");
 assert.equal(activeDriverRows.length,1,"issued driver available and active through REST");
 console.log("[QA HTTP] PASS placement, assignment, driver independently readable via PostgREST");
 // Database-assigned valid_from may be a few milliseconds ahead of the app
 // clock immediately after issue. Wait only until the issued time is valid.
 // Never bypass the real placement assignment validity check.
 const initialEffectiveAt=Date.parse(assignmentRows[0].valid_from);
 assert(Number.isFinite(initialEffectiveAt),"issued assignment valid_from must parse");
 const initialWait=initialEffectiveAt-Date.now();
 assert(initialWait < 5000,"database and Next clock skew exceeds safe initial QA wait");
 if(initialWait > 0) await new Promise(resolve=>setTimeout(resolve,initialWait+25));
 console.log("[QA HTTP] PASS first assignment became effective without bypassing validity");
 
 const scan=await browser("/p/"+token);
 status(scan,303,"active QR scan");
 redirectTo(scan,"/discover");
 const cookie=signedCookie(scan);
 console.log("[QA HTTP] PASS 15-minute secure HttpOnly signed cookie created");
 // Follow the actual passenger landing, not merely the redirect header.
 const discovery=await browser("/discover",cookie);
 status(discovery,200,"QR passenger discovery landing");
 const discoveryHtml=await discovery.text();
 // Assert the actual mission-led copy introduced by the seatback-card branch.
 // Ignore embedded scripts so the promise must appear in rendered markup.
 const landingMarkup=discoveryHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"");
 assert(landingMarkup.includes("Great businesses deserve to be discovered."),"mission headline on QR landing");
 assert(landingMarkup.includes("The quality of their work should matter more than the size of their advertising budget."),"independent entrepreneur promise on QR landing");
 assert(landingMarkup.includes("Discover hidden gems, experience their craft, and support independent businesses."),"passenger promise on QR landing");
 assert(discoveryHtml.includes("/go/"+business),"approved QA listing has an outbound link in general discovery");
 assert(discoveryHtml.includes("/miami?view=all"),"discovery links directly to full directory without redirect loop");
 assert(discoveryHtml.includes("Approved pilot participant"),"current approval status visible in discovery");
 assert(!discoveryHtml.includes("Foxy Studio"),"unapproved founding candidate must not reach passenger HTML");
 const unapprovedFoundingAction=await browser("/go/foxy-studio",cookie);
 status(unapprovedFoundingAction,404,"unapproved founding candidate outbound denied");
 console.log("[QA HTTP] PASS actual discovery landing and fail-closed founding collection");
 // Real feedback submits against the actual route and PostgreSQL table. All
 // identities, credentials, and form responses below are synthetic.
 assert(discoveryHtml.includes("Help us support local businesses."),"passenger merchant-support reminder must render in local QA");
 const driverPage=await browser("/driver-weekly-feedback");
 status(driverPage,200,"private-invitation driver feedback page");
 assert((await driverPage.text()).includes("Your weekly driver check-in"),"driver check-in form must render");
 const beforeFeedback=await feedbackRows();
 assert.equal(beforeFeedback.length,0,"fresh QA run starts without surveys");
 const invitationA=invite(placementId,assignmentA,driverA);
 status(await feedback(passengerInput),401,"passenger feedback without QR proof");
 status(await feedback(passengerInput,{cookie,origin:"https://untrusted.invalid"}),403,"cross-origin feedback denied");
 status(await feedback({...passengerInput,businessSlug:"foxy-studio"},{cookie}),403,"unapproved business feedback denied");
 status(await feedback(driverInput,{cookie}),401,"passenger proof cannot authorize driver check-in");
 status(await feedback(driverInput,{invitation:"forged.invalid"}),401,"forged driver invitation denied");
 assert.equal((await feedbackRows()).length,0,"rejected surveys must not persist");
 const earliest=Date.now();
 const savedGuide=await feedback(passengerInput,{cookie});
 status(savedGuide,201,"guide feedback persisted");
 assert.equal((await savedGuide.json()).recorded,true);
 status(await feedback(passengerInput,{cookie}),409,"guide feedback retry deduplicated");
 const merchantInput={...passengerInput,businessSlug:business,answers:{...passengerInput.answers,newDiscovery:"yes"}};
 status(await feedback(merchantInput,{cookie}),201,"approved business feedback persisted separately");
 status(await feedback(merchantInput,{cookie}),409,"merchant feedback retry deduplicated");
 status(await feedback(driverInput,{invitation:invitationA}),201,"driver weekly check-in persisted");
 status(await feedback(driverInput,{invitation:invitationA}),409,"driver weekly retry deduplicated");
 let surveyRows=await feedbackRows();
 assert.equal(surveyRows.length,3,"exactly two passenger subjects and one weekly check-in");
 assert(surveyRows.every(r=>r.placement_id===placementId&&r.assignment_id===assignmentA&&r.driver_id===driverA&&r.campaign_code==="miami_qa"&&r.is_qa===true&&r.test_run_id===runId));
 assert(surveyRows.every(r=>Date.parse(r.occurred_at)>=earliest-1000&&Date.parse(r.occurred_at)<=Date.now()+1000),"server timestamps must be recent");
 assert.equal(surveyRows.filter(r=>r.kind==="passenger"&&r.business_slug===null).length,1);
 assert.equal(surveyRows.filter(r=>r.kind==="passenger"&&r.business_slug===business).length,1);
 assert.equal(surveyRows.filter(r=>r.kind==="driver"&&r.business_slug===null).length,1);
 assert.deepEqual(surveyRows.find(r=>r.kind==="passenger"&&r.business_slug===null).answers,passengerInput.answers);
 assert.deepEqual(surveyRows.find(r=>r.kind==="passenger"&&r.business_slug===business).answers,merchantInput.answers);
 assert.deepEqual(surveyRows.find(r=>r.kind==="driver").answers,driverInput.answers);
 console.log("[QA HTTP] PASS independent database readback, attribution, answers and server timestamps");

 // Direct PostgREST probes bypass the app to exercise database grants and triggers.
 const anonymousFeedback=await fetch(api+"/rlg_pilot_feedback?select=kind");
 assert([401,403].includes(anonymousFeedback.status),"anonymous survey reads must be denied");
 console.log("[QA HTTP] PASS anonymous survey reads denied");
 const baseFeedback=surveyRows.find(r=>r.kind==="passenger"&&r.business_slug===null);
 const freshFeedback=overrides=>({...baseFeedback,idempotency_key:randomBytes(32).toString("hex"),...overrides});
 deniedWrite(await rawFeedback(freshFeedback({driver_id:driverB})),"database rejects mismatched driver");
 deniedWrite(await rawFeedback(freshFeedback({is_qa:false})),"database rejects non-QA survey");
 deniedWrite(await rawFeedback(freshFeedback({business_slug:"foxy-studio"})),"database rejects unapproved business");
 deniedWrite(await rawFeedback(freshFeedback({answers:{...passengerInput.answers,newDiscovery:"invented"}})),"database rejects invalid answers");
 for(const [method,body] of [["PATCH",JSON.stringify({answers:{...passengerInput.answers,returnIntent:"no"}})],["DELETE",undefined]]){
  const mutation=await fetch(api+"/rlg_pilot_feedback?idempotency_key=eq."+baseFeedback.idempotency_key,{method,headers,body});
  assert([401,403].includes(mutation.status),"service-role "+method+" on survey evidence must be denied");
  console.log("[QA HTTP] PASS service-role "+method+" denied");
 }
 assert.equal((await feedbackRows()).length,3,"database denials preserve exactly three survey records");
 // A synthetic observation from another disposable run must not enter this run's report.
 const otherRunId=randomUUID();
 status(await rawFeedback(freshFeedback({test_run_id:otherRunId})),201,"separate QA run fixture");
 assert.equal((await feedbackRows()).length,3,"run-scoped survey rows remain unchanged");

 const scanAgain=await browser("/p/"+token);
 status(scanAgain,303,"repeat scan");
 let rows=await events();
 validateEventSet(rows,placementId,assignmentA,0,1);
 console.log("[QA HTTP] PASS same-window scan deduplication");

 const forged=await browser("/go/"+business+"?driver=forged-driver&url=https%3A%2F%2Fevil.invalid");
 status(forged,307,"no-cookie outbound navigation");
 assert.notEqual(new URL(forged.headers.get("location")).hostname,"evil.invalid");
 rows=await events();validateEventSet(rows,placementId,assignmentA,0,1);
 console.log("[QA HTTP] PASS forged legacy driver has no placement credit");
 for(let i=0;i<2;i++){
  const click=await browser("/go/"+business+"?driver=forged-driver&url=https%3A%2F%2Fevil.invalid",cookie);
  status(click,307,"signed outbound click "+(i+1));
  assert.equal(new URL(click.headers.get("location")).protocol,"https:");
  assert.notEqual(new URL(click.headers.get("location")).hostname,"evil.invalid");
 }
 rows=await events();validateEventSet(rows,placementId,assignmentA,1,1);
 console.log("[QA HTTP] PASS verified outbound click persisted and deduplicated");
 const legacyResponse=await fetch(app+"/api/discovery/feedback",{method:"POST",headers:{"Content-Type":"application/json",Origin:app,Cookie:cookie},body:JSON.stringify({businessSlug:business,novelty:"new",intent:"yes"})});
 status(legacyResponse,404,"retired duplicate feedback endpoint denied");
 const simultaneous=await Promise.all([feedback(merchantInput,{cookie}),feedback(merchantInput,{cookie})]);
 assert.deepEqual(simultaneous.map(x=>x.status),[409,409]);
 assert.deepEqual(await businessFeedbackRows(),[{business_slug:business,novelty:"new",intent:"yes"}]);
 assert.equal((await feedbackRows()).length,3,"one canonical business answer; no duplicate writer");
 validateEventSet(await events(),placementId,assignmentA,1,1);
 console.log("[QA HTTP] PASS single-source feedback readback and no attribution events");
 // Revoke merchant approval while the driver placement and cookie remain valid.
 // A subsequent passenger redirect may remain navigable in this draft,
 // but no new QR-attributed business event may be stored.
 const evidenceBase="/rlg_business_verification_evidence";
 await rest(evidenceBase,{method:"POST",body:JSON.stringify({
  business_id:"44444444-4444-4444-8444-444444444444",
  source_type:"other",source_reference:"LOCAL-HTTP-REVOKE",
  evidence_summary:"Synthetic approval withdrawal",reviewed_by:"qa-test",
  reviewed_at:new Date(Date.now()+1000).toISOString(),status:"rejected"
 })});
 const revokedPage=await browser("/miami?view=all");
 status(revokedPage,200,"revoked merchant passenger directory");
 const revokedHtml=await revokedPage.text();
 assert(!revokedHtml.includes("Currently approved pilot merchant"),
   "revoked merchant must not display an approved pilot label");
 assert(revokedHtml.includes("Independent public listing"),
   "public directory must remain useful when approval is withdrawn");
 console.log("[QA HTTP] PASS revoked merchant partner claim removed");
 status(await fetch(impactCsvUrl,{redirect:"manual",headers:{Authorization:reviewCredentials}}),404,"withdrawn business impact export denied");
 status(await checkin(merchantToken),403,"withdrawn merchant check-in denied");
 status(await feedback(merchantInput,{cookie}),403,"withdrawn merchant feedback denied");
 deniedWrite(await rawFeedback(freshFeedback({business_slug:business})),"database rejects feedback for withdrawn merchant");
 assert.equal((await feedbackRows()).length,3,"merchant revocation preserves prior feedback");

 status(await fetch(merchantCsvUrl,{redirect:"manual",headers:{Authorization:reviewCredentials}}),404,"withdrawn merchant weekly export denied");
 const revokedRows=await rest("/rlg_public_verified_businesses?select=id&slug=eq."+business);
 assert.equal(revokedRows.length,0,"revoked business must disappear from service publication view");
 // Use a brand-new idempotency key: reusing the old cookie click would only
 // test duplicate suppression, not the database's merchant-approval guard.
 const revokedEventResponse=await fetch(api+"/rlg_placement_events",{
  method:"POST",headers:{...headers,Prefer:"return=minimal"},body:JSON.stringify({
   placement_id:placementId,assignment_id:assignmentA,driver_id:driverA,
   campaign_code:"miami_qa",event_type:"business_action_click",
   business_slug:business,idempotency_key:"placement:business_action_click:"+randomBytes(32).toString("hex"),
   is_qa:true,test_run_id:runId,metadata:{source:"qa-revocation-negative-test"}
  })
 });
 assert([400,403,409,422].includes(revokedEventResponse.status),
   "a new event for a revoked merchant must fail at database trigger");
 rows=await events();validateEventSet(rows,placementId,assignmentA,1,1);
 console.log("[QA HTTP] PASS revoked merchant blocked by authoritative event trigger");
 await rest(evidenceBase,{method:"POST",body:JSON.stringify({
  business_id:"44444444-4444-4444-8444-444444444444",
  source_type:"other",source_reference:"LOCAL-HTTP-REAPPROVE",
  evidence_summary:"Synthetic reinstatement",reviewed_by:"qa-test",
  reviewed_at:new Date(Date.now()+2000).toISOString(),status:"approved"
 })});


 const reapprovedPage=await browser("/miami?view=all");
 status(reapprovedPage,200,"reapproved merchant passenger directory");
 assert((await reapprovedPage.text()).includes("Currently approved pilot merchant"),
   "fresh merchant approval must restore the passenger-facing status");
 console.log("[QA HTTP] PASS reinstated merchant publication label restored");
 const changed=await rpc("replace",placementId,driverB);
 const assignmentB=changed.assignmentId;
 assert.notEqual(assignmentA,assignmentB);
 const oldCookieClick=await browser("/go/"+business,cookie);
 status(oldCookieClick,307,"outbound continues after reassignment");
 rows=await events();validateEventSet(rows,placementId,assignmentA,1,1);
 console.log("[QA HTTP] PASS stale driver proof created no post-reassignment event");
 status(await feedback(merchantInput,{cookie}),403,"stale QR feedback rejected");
 status(await feedback(driverInput,{invitation:invitationA}),403,"stale weekly driver invitation rejected");
 deniedWrite(await rawFeedback(freshFeedback({})),"database rejects historical assignment feedback");
 assert.equal((await feedbackRows()).length,3,"reassignment preserves prior feedback");

 // Wait only for the database-issued replacement start instant to become
 // effective on the Next.js clock. Never relax production time-window checks.
 const replacementRows=await rest("/rlg_vehicle_assignments?select=valid_from&id=eq."+assignmentB);
 assert.equal(replacementRows.length,1,"replacement assignment must be visible");
 const effectiveAt=Date.parse(replacementRows[0].valid_from);
 assert(Number.isFinite(effectiveAt),"replacement start must be a valid timestamp");
 const timeUntilEffective=effectiveAt-Date.now();
 assert(timeUntilEffective<5000,"database and Next clock skew exceeds safe QA wait");
 if(timeUntilEffective>0) await new Promise(resolve=>setTimeout(resolve,timeUntilEffective+25));
 const nextScan=await browser("/p/"+token);
 status(nextScan,303,"QR resolves to current assignment");
 redirectTo(nextScan,"/discover");
 const cookieB=signedCookie(nextScan);
 const nextClick=await browser("/go/"+business,cookieB);
 status(nextClick,307,"new driver outbound");
 rows=await events();
 validateEventSet(rows,placementId,assignmentA,1,1);
 validateEventSet(rows,placementId,assignmentB,1,1);
 console.log("[QA HTTP] PASS reassigned driver generates separately attributed QA evidence");
 const invitationB=invite(placementId,assignmentB,driverB);
 status(await feedback(driverInput,{invitation:invitationB}),201,"replacement driver weekly check-in");
 status(await feedback(driverInput,{invitation:invitationB}),409,"replacement driver weekly check-in deduplicated");
 const secondBusiness={...merchantInput,answers:{...merchantInput.answers,newDiscovery:"known_learned",visitIntent:"maybe"}};
 const simultaneousFeedback=await Promise.all([feedback(secondBusiness,{cookie:cookieB}),feedback(secondBusiness,{cookie:cookieB})]);
 assert.deepEqual(simultaneousFeedback.map(x=>x.status).sort(),[201,409],"concurrent canonical writes persist exactly once");
 assert.equal((await feedbackRows()).length,5);
 const summary=await rest("/rlg_discovery_feedback_summary_qa?test_run_id=eq."+encodeURIComponent(runId));
 assert.equal(summary.length,1);assert.equal(summary[0].responses,2);assert.equal(summary[0].novelty_answered,2);assert.equal(summary[0].new_business,1);assert.equal(summary[0].intent_answered,2);assert.equal(summary[0].intent_yes,1);assert.equal(summary[0].intent_maybe,1);
 console.log("[QA HTTP] PASS independent feedback denominators and aggregate database readback");
 const feedbackReport=await fetch(feedbackReportUrl,{redirect:"manual",headers:{Authorization:reviewCredentials},cache:"no-store"});
 status(feedbackReport,200,"authorized feedback report");
 const reportHtml=(await feedbackReport.text()).replace(/<!--[^]*?-->/g,"");
 assert(reportHtml.includes("Recorded feedback submissions: 2"),"report displays persisted response count");
 assert(reportHtml.includes("1 new / 2 answered"),"report uses novelty answered denominator");
 assert(reportHtml.includes("1 yes / 2 answered"),"report uses intent answered denominator");
 assert(!reportHtml.includes(token)&&!reportHtml.includes(jwt),"report contains no opaque token or JWT");
 console.log("[QA HTTP] PASS operator report displays independent persisted counts");
 // Independently distinguish database completeness, clock-window and render/export failures.
 const probeQuery=new URLSearchParams({select:"business_slug,novelty,intent,created_at",test_run_id:"eq."+runId,business_slug:"eq."+business,order:"created_at.asc",limit:"1000"});
 const probe=await fetch(api+"/rlg_discovery_feedback_qa?"+probeQuery,{headers:{...headers,Prefer:"count=exact"},redirect:"manual",cache:"no-store"});
 status(probe,200,"merchant evidence exact-count probe");
 const probeRows=await probe.json();
 assert(Array.isArray(probeRows)&&probeRows.length===2,"merchant evidence must contain exactly the two persisted QA rows");
 const exactRange=probe.headers.get("content-range")==="0-1/2";
 assert(exactRange,"merchant evidence exact Content-Range does not match persisted row count");
 // The database lives in a VM whose clock can briefly lead the host. Wait only
 // for the actual persisted timestamps to precede the strict report cutoff.
 const {waitMs, inWindow}=await waitForReportWindow(probeRows.map(row=>row.created_at));
 console.log("[QA HTTP] merchant report clock synchronization: waited_ms="+waitMs);
 console.log("[QA HTTP] merchant report probe: persisted=2 complete_range="+exactRange+" in_window="+inWindow);
 assert.equal(inWindow,2,"merchant evidence is outside the local reporting clock/window");
 const impactPage=await fetch(impactUrl,{redirect:"manual",headers:{Authorization:reviewCredentials},cache:"no-store"});
 status(impactPage,200,"authorized merchant impact page");
 const impactHtml=(await impactPage.text()).replace(/<!--[^]*?-->/g,"");

 const impactExport=await fetch(impactCsvUrl,{redirect:"manual",headers:{Authorization:reviewCredentials},cache:"no-store"});
 const csv=await impactExport.text();
 console.log("[QA HTTP] merchant impact diagnostic: dashboard_status="+impactPage.status+" export_status="+impactExport.status+" has_novelty="+impactHtml.includes("1 of 2 answered")+" has_intent="+impactHtml.includes("1 of 2 answered")+" unavailable="+impactHtml.includes("complete evidence is unavailable")+" csv_novelty="+csv.includes('"new_discovery","1","2"')+" csv_intent="+csv.includes('"visit_or_contact_yes","1","2"'));
 assert(impactHtml.includes("Merchant discovery impact")&&impactHtml.includes("1 of 2 answered")&&impactHtml.includes("1 of 2 answered"),"individual merchant impact shows exact answered denominators");
 status(impactExport,200,"approved merchant CSV report");
 assert(impactExport.headers.get("content-type")?.includes("text/csv"));
 assert(impactExport.headers.get("cache-control")?.includes("no-store"));
 assert(impactExport.headers.get("content-disposition")?.includes("attachment"));
 assert(csv.includes("QA ONLY")&&csv.includes('"new_discovery","1","2"')&&csv.includes('"visit_or_contact_yes","1","2"'),"CSV contains complete persisted feedback and denominators");
 assert(csv.includes('"Merchant-confirmed referrals","Not collected in this report"'));
 assert(!csv.includes(token)&&!csv.includes(jwt)&&!csv.includes(runId),"CSV excludes QA secrets and identifiers");
 status(await fetch(app+"/internal/api/merchant-impact?business=unknown-qa-business",{redirect:"manual",headers:{Authorization:reviewCredentials}}),404,"unapproved business CSV denied");
 console.log("[QA HTTP] PASS merchant report and CSV evidence, access and privacy checks");

 await rpc("revoke",placementId,null);
 const stopped=await browser("/p/"+token);
 status(stopped,404,"revoked placement QR rejected");
 const revokedClick=await browser("/go/"+business,cookieB);
 status(revokedClick,307,"outbound remains accessible after QR revocation");
 rows=await events();
 validateEventSet(rows,placementId,assignmentA,1,1);
 validateEventSet(rows,placementId,assignmentB,1,1);
 assert.equal(rows.length,4,"No extra events on revoked proof");
 status(await feedback(merchantInput,{cookie:cookieB}),403,"revoked QR feedback rejected");
 status(await feedback(driverInput,{invitation:invitationB}),403,"revoked driver invitation rejected");
 assert.equal((await businessFeedbackRows()).length,2,"revocation creates no additional business feedback");
 surveyRows=await feedbackRows();
 assert.equal(surveyRows.length,5,"revocation preserves five canonical survey records");
 assert.equal(surveyRows.filter(r=>r.assignment_id===assignmentB).length,2);
 assert(surveyRows.filter(r=>r.assignment_id===assignmentB).every(r=>r.driver_id===driverB));
 const report=summarizeQaFeedback(surveyRows,runId);
 assert.equal(report.guide.responses,1);
 assert.equal(report.guide.newDiscoveries,1);
 assert.equal(report.businesses.length,1);
 assert.equal(report.businesses[0].responses,2);
 assert.equal(report.businesses[0].newDiscoveries,1);
 assert.equal(report.businesses[0].learnedSomethingNew,1);
 assert.equal(report.driverCheckIns.responses,2);
 assert.equal(report.excluded,0);
 console.log("[QA HTTP] PASS canonical evidence reconciles all survey subjects");
 console.log("[QA HTTP] PASS revocation blocks new attribution; prior events preserved");
 const query=new URLSearchParams({select:IMPACT_FIELDS,test_run_id:"eq."+runId,order:"scope.asc,business_slug.asc"});
 const impactRead=await fetch(api+"/rlg_pilot_impact_qa?"+query.toString(),{headers:{...headers,Prefer:"count=exact"}});
 status(impactRead,200,"independent aggregate view readback");
 const impactRows=parseQaImpactRows(await impactRead.json(),runId,impactRead.headers.get("content-range"));
 assert.equal(impactRows.length,3);
 const guideImpact=impactRows.find(r=>r.scope==="guide");
 const merchantImpact=impactRows.find(r=>r.scope==="business");
 const driverImpact=impactRows.find(r=>r.scope==="driver");
 assert.equal(guideImpact.raw_scans,2);
 assert.equal(guideImpact.responses,1);
 assert.equal(guideImpact.new_discoveries,1);
 assert.equal(merchantImpact.business_slug,business);
 assert.equal(merchantImpact.outbound_clicks,2);
 assert.equal(merchantImpact.responses,2);
 assert.equal(merchantImpact.known_learned,1);
 assert.equal(merchantImpact.new_discoveries,1);
 assert.equal(driverImpact.responses,2);
 assert.equal(driverImpact.driver_interest,2);
 assert.equal(driverImpact.driver_continue,2);
 assert(!JSON.stringify(impactRows).includes(driverA));
 assert(!JSON.stringify(impactRows).includes("idempotency_key"));
 const otherView=await rest("/rlg_pilot_impact_qa?select=scope,responses&test_run_id=eq."+otherRunId);
 assert.deepEqual(otherView,[{scope:"guide",responses:1}]);
 console.log("[QA HTTP] PASS aggregate reconciliation, distinct scopes, run isolation and no row identity");
 for(const method of ["PATCH","DELETE"]){
  const denied=await fetch(api+"/rlg_pilot_impact_qa?test_run_id=eq."+runId,{method,headers,body:method==="PATCH"?JSON.stringify({responses:999}):undefined});
  const denialBody = await denied.json().catch(() => null);
  const code = denialBody?.code;
  const message = String(denialBody?.message ?? "");

  const expected = method === "PATCH"
    ? "cannot update view"
    : "cannot delete from view";

  const readOnlyDenial =
    denied.status === 500 &&
    code === "55000" &&
    message.toLowerCase().includes(expected) &&
    message.includes("rlg_pilot_impact_qa");

  const privilegeDenial =
    [401,403].includes(denied.status) && code === "42501";

  assert(readOnlyDenial || privilegeDenial,
    "Unexpected impact mutation response: " + method +
    " HTTP " + denied.status + " " + (code ?? "no-code") +
    " " + message);

  const reread = await fetch(
    api+"/rlg_pilot_impact_qa?"+query.toString(),
    {headers:{...headers,Prefer:"count=exact"}}
  );
  assert.equal(reread.status,200);
  assert.deepEqual(
    parseQaImpactRows(await reread.json(),runId,
      reread.headers.get("content-range")),impactRows
  );
  const stable = records => records.map(r=>JSON.stringify(r)).sort();
  assert.deepEqual(stable(await feedbackRows()),stable(surveyRows));
  assert.deepEqual(stable(await events()),stable(rows));
  console.log("[QA HTTP] PASS "+method+
    " denied; aggregate and underlying evidence unchanged");
 }
 // The projection has computed columns as well as explicit read-only grants.
 // PostgreSQL can reject a legacy payload at either boundary. Require the
 // exact SQLSTATE/status and view-specific message, not an arbitrary failure.
 const legacyBefore=await rest("/rlg_discovery_feedback_qa?select=*&order=receipt.asc");
 const canonicalBefore=await feedbackRows();
 const eventsBefore=await events();
 const legacyWrite=await fetch(api+"/rlg_discovery_feedback_qa",{method:"POST",headers:{...headers,Prefer:"return=minimal"},body:JSON.stringify({receipt:randomBytes(32).toString("hex"),test_run_id:runId,business_slug:business,novelty:"new",intent:"yes"})});
 const legacyDenial=await legacyWrite.json().catch(()=>null);
 const legacyCode=legacyDenial?.code;
 const legacyMessage=String(legacyDenial?.message ?? "").toLowerCase();
 const legacyNamed=legacyMessage.includes("rlg_discovery_feedback_qa");
 const legacyPrivilege=[401,403].includes(legacyWrite.status) &&
   legacyCode==="42501" && legacyNamed && legacyMessage.includes("permission denied");
 const legacyComputed=legacyWrite.status===400 && legacyCode==="0A000" &&
   legacyNamed && /cannot insert into column "(novelty|intent)" of view/.test(legacyMessage);
 const legacyReadOnly=legacyWrite.status===500 && legacyCode==="55000" &&
   legacyNamed && legacyMessage.includes("cannot insert into view");
 const safeLegacyCode=typeof legacyCode==="string" && /^[A-Z0-9]{5,9}$/.test(legacyCode)
   ? legacyCode : "no-code";
 console.log("[QA HTTP] legacy POST diagnostic: status="+legacyWrite.status+
   " code="+safeLegacyCode+" view_named="+legacyNamed+
   " privilege="+legacyPrivilege+" computed_column="+legacyComputed+
   " read_only="+legacyReadOnly);
 assert(legacyPrivilege||legacyComputed||legacyReadOnly,
   "legacy projection must be non-writable; unexpected HTTP "+
   legacyWrite.status+" / "+safeLegacyCode);
 const sortedEvidence=records=>records.map(r=>JSON.stringify(r)).sort();
 assert.deepEqual(await rest("/rlg_discovery_feedback_qa?select=*&order=receipt.asc"),legacyBefore);
 assert.deepEqual(sortedEvidence(await feedbackRows()),sortedEvidence(canonicalBefore));
 assert.deepEqual(sortedEvidence(await events()),sortedEvidence(eventsBefore));
 assert.equal(canonicalBefore.length,5);
 assert.equal((await businessFeedbackRows()).length,2);
 console.log("[QA HTTP] PASS legacy POST denied; projection, canonical feedback and events unchanged");
 const dashboard=await fetch(app+"/internal/pilot-impact",{redirect:"manual",headers:{Authorization:reviewCredentials},cache:"no-store"});
 status(dashboard,200,"authorized populated impact dashboard");
 const overviewHtml=await dashboard.text();
 for(const label of ["Pilot evidence overview","Business-specific impact","Learned something new","Driver feedback",business]) assert(overviewHtml.includes(label),label+" is visible");
 for(const privateValue of [driverA,driverB,otherRunId,"Feedback storage is unavailable","Local QA Reviewer"]) assert(!overviewHtml.includes(privateValue),"private or invalid evidence is not rendered");
 console.log("[QA HTTP] PASS protected dashboard renders persisted aggregate only");

 console.log("[QA HTTP] PASS real local Next.js + PostgREST + PostgreSQL integration, QA ONLY");
}catch(e){
 console.error("[QA HTTP] FAIL "+(e instanceof Error?e.message:String(e)));
 process.exitCode=1;
}


