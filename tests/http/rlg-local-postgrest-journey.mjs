#!/usr/bin/env node
// Real local-only HTTP verification against disposable PostgREST and Next.js.
// No Supabase cloud endpoint, payments, production data or real riders.
import assert from "node:assert/strict";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { waitForReportWindow } from "./rlg-report-clock.mjs";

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
async function feedback(cookie, answers={businessSlug:business,novelty:"new",intent:"yes"}) {
 return fetch(app+"/api/discovery/feedback",{method:"POST",headers:{"Content-Type":"application/json",Origin:app,...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(answers)});
}
async function feedbackRows(){
 return rest("/rlg_discovery_feedback_qa?select=business_slug,novelty,intent&test_run_id=eq."+encodeURIComponent(runId));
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
 assert(discoveryHtml.includes("Discover extraordinary local businesses you might otherwise never find."),"passenger promise on QR landing");
 assert(discoveryHtml.includes("/go/"+business),"approved QA listing has an outbound link in general discovery");
 assert(discoveryHtml.includes("/miami?view=all"),"discovery links directly to full directory without redirect loop");
 assert(discoveryHtml.includes("Approved pilot participant"),"current approval status visible in discovery");
 assert(!discoveryHtml.includes("Foxy Studio"),"unapproved founding candidate must not reach passenger HTML");
 const unapprovedFoundingAction=await browser("/go/foxy-studio",cookie);
 status(unapprovedFoundingAction,404,"unapproved founding candidate outbound denied");
 console.log("[QA HTTP] PASS actual discovery landing and fail-closed founding collection");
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
 status(await feedback(""),403,"feedback without QR proof rejected");
 status(await feedback(cookie,{businessSlug:"foxy-studio",novelty:"new",intent:null}),404,"unapproved founding feedback denied");
 const simultaneousFeedback=await Promise.all([feedback(cookie),feedback(cookie)]);
 assert.deepEqual(simultaneousFeedback.map(res=>res.status).sort(),[200,201],"concurrent identical feedback submits exactly once");
 const concurrentResults=await Promise.all(simultaneousFeedback.map(res=>res.json()));
 assert.deepEqual(concurrentResults.map(result=>result.result).sort(),["already_recorded","recorded"]);
 console.log("[QA HTTP] PASS concurrent feedback stored exactly once");
 const duplicateFeedback=await feedback(cookie,{businessSlug:business,novelty:"not_this_time",intent:"no"});
 status(duplicateFeedback,200,"feedback retry idempotent");
 assert.equal((await duplicateFeedback.json()).result,"already_recorded");
 assert.deepEqual(await feedbackRows(),[{business_slug:business,novelty:"new",intent:"yes"}]);
 validateEventSet(await events(),placementId,assignmentA,1,1);
 console.log("[QA HTTP] PASS feedback readback and no attribution events");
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
 status(await feedback(cookie),403,"stale QR feedback rejected");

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
 status(await feedback(cookieB,{businessSlug:business,novelty:null,intent:"maybe"}),201,"optional question feedback persisted");
 const summary=await rest("/rlg_discovery_feedback_summary_qa?test_run_id=eq."+encodeURIComponent(runId));
 assert.equal(summary.length,1);assert.equal(summary[0].responses,2);assert.equal(summary[0].novelty_answered,1);assert.equal(summary[0].new_business,1);assert.equal(summary[0].intent_answered,2);assert.equal(summary[0].intent_yes,1);assert.equal(summary[0].intent_maybe,1);
 console.log("[QA HTTP] PASS independent feedback denominators and aggregate database readback");
 const feedbackReport=await fetch(feedbackReportUrl,{redirect:"manual",headers:{Authorization:reviewCredentials},cache:"no-store"});
 status(feedbackReport,200,"authorized feedback report");
 const reportHtml=(await feedbackReport.text()).replace(/<!--[^]*?-->/g,"");
 assert(reportHtml.includes("Recorded feedback submissions: 2"),"report displays persisted response count");
 assert(reportHtml.includes("1 new / 1 answered"),"report uses novelty answered denominator");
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
 console.log("[QA HTTP] merchant impact diagnostic: dashboard_status="+impactPage.status+" export_status="+impactExport.status+" has_novelty="+impactHtml.includes("1 of 1 answered")+" has_intent="+impactHtml.includes("1 of 2 answered")+" unavailable="+impactHtml.includes("complete evidence is unavailable")+" csv_novelty="+csv.includes('"new_discovery","1","1"')+" csv_intent="+csv.includes('"visit_or_contact_yes","1","2"'));
 assert(impactHtml.includes("Merchant discovery impact")&&impactHtml.includes("1 of 1 answered")&&impactHtml.includes("1 of 2 answered"),"individual merchant impact shows exact answered denominators");
 status(impactExport,200,"approved merchant CSV report");
 assert(impactExport.headers.get("content-type")?.includes("text/csv"));
 assert(impactExport.headers.get("cache-control")?.includes("no-store"));
 assert(impactExport.headers.get("content-disposition")?.includes("attachment"));
 assert(csv.includes("QA ONLY")&&csv.includes('"new_discovery","1","1"')&&csv.includes('"visit_or_contact_yes","1","2"'),"CSV contains complete persisted feedback and denominators");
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
 status(await feedback(cookieB),403,"revoked QR feedback rejected");
 assert.equal((await feedbackRows()).length,2,"revocation creates no additional feedback");
 console.log("[QA HTTP] PASS revocation blocks new attribution; prior events preserved");
 console.log("[QA HTTP] PASS real local Next.js + PostgREST + PostgreSQL integration, QA ONLY");
}catch(e){
 console.error("[QA HTTP] FAIL "+(e instanceof Error?e.message:String(e)));
 process.exitCode=1;
}


