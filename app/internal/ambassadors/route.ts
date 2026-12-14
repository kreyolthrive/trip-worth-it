import { isRlgAdmin, adminDenied, rlgAdminRows } from "@/lib/rlgAdmin";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Enrollment={id:string;driver_id:string;status:string;joined_at:string;agreement_version:string|null};
type Claim={id:string;enrollment_id:string;source_event_key:string;status:string;transaction_id:string|null;reward_ledger_id:string|null;created_at:string};
function esc(s:unknown){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]||c));}
export async function GET(){
 if(!await isRlgAdmin())return adminDenied();
 try{
 const [enrollments,claims]=await Promise.all([
  rlgAdminRows<Enrollment>("rlg_ambassador_enrollments","select=id,driver_id,status,joined_at,agreement_version&order=joined_at.desc&limit=100"),
  rlgAdminRows<Claim>("rlg_ambassador_reward_claims","select=id,enrollment_id,source_event_key,status,transaction_id,reward_ledger_id,created_at&order=created_at.desc&limit=100")]);
 const tr=(rows:Record<string,unknown>[],keys:string[])=>rows.map(row=>"<tr>"+keys.map(k=>"<td>"+esc(row[k])+"</td>").join("")+"</tr>").join("");
 const actions=(kind:"enrollment"|"claim",status:string,id:string)=>{
  const opts=kind==="enrollment"?(status==="pending"?["approve","reject"]:status==="approved"?["suspend"]:[]):(status==="pending"?["approve","reject","dispute"]:["approved","paid"].includes(status)?["dispute"]:[]);
  return opts.map(action=>`<form action="/api/internal/ambassador-review" method="post" style="display:inline-block;margin:3px"><input type="hidden" name="kind" value="${esc(kind)}"><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="action" value="${esc(action)}"><button type="submit">${esc(action)}</button></form>`).join("");
 };
 const table=(rows:Record<string,unknown>[],keys:string[],kind:"enrollment"|"claim")=>"<div style='overflow-x:auto'><table><thead><tr>"+keys.map(k=>"<th>"+esc(k)+"</th>").join("")+"<th>Review</th></tr></thead><tbody>"+rows.map(row=>"<tr>"+keys.map(k=>"<td>"+esc(row[k])+"</td>").join("")+"<td>"+actions(kind,String(row.status||""),String(row.id||""))+"</td></tr>").join("")+"</tbody></table></div>";
 return new Response(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ambassador review | Rider Local Guide</title><style>body{font-family:system-ui;margin:2rem;color:#0f172a}table{border-collapse:collapse;min-width:850px}th,td{padding:.7rem;border:1px solid #cbd5e1;text-align:left}td{overflow-wrap:anywhere}th{background:#e2e8f0}section{margin:2rem 0}</style></head><body><h1>Driver Ambassador Rewards — internal review</h1><p>Administrative review actions require authenticated same-origin requests and database eligibility checks. No reward is payable until campaign rules, conversion verification, and account eligibility have been approved. Payment execution is disabled.</p><section><h2>Enrollments</h2>${table(enrollments as unknown as Record<string,unknown>[],["id","driver_id","status","joined_at","agreement_version"],"enrollment")}</section><section><h2>Reward claims</h2>${table(claims as unknown as Record<string,unknown>[],["id","enrollment_id","status","source_event_key","transaction_id","reward_ledger_id","created_at"],"claim")}</section></body></html>`,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"}});
 }catch{return new Response("Ambassador review unavailable",{status:503,headers:{"Cache-Control":"no-store"}});}
}
