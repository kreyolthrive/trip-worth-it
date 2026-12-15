import { isRlgAdmin, adminDenied, rlgAdminRows } from "@/lib/rlgAdmin";
export const runtime="nodejs"; export const dynamic="force-dynamic";
type Feedback={id:string; created_at:string; useful:boolean|null; easy_to_use:boolean|null; relevant:boolean|null; rating:number|null; category:string|null;requested_categories:string|null;improvement:string|null;comments:string|null;campaign_code:string|null};
function esc(s:unknown){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]||c));}
export async function GET(){
 if(!await isRlgAdmin())return adminDenied();
 try{
 const items=await rlgAdminRows<Feedback>("rlg_passenger_feedback","select=id,created_at,useful,easy_to_use,relevant,rating,category,requested_categories,improvement,comments,campaign_code&order=created_at.desc&limit=100");
 const rows=items.map(f=>`<tr><td>${esc(f.created_at)}</td><td>${esc(f.rating)}</td><td>${esc(f.useful)}</td><td>${esc(f.easy_to_use)}</td><td>${esc(f.relevant)}</td><td>${esc(f.category)}</td><td>${esc(f.requested_categories)}</td><td>${esc(f.improvement)}</td><td>${esc(f.comments)}</td><td>${esc(f.campaign_code)}</td></tr>`).join("");
 return new Response(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Feedback review | Rider Local Guide</title><style>body{font-family:system-ui;margin:2rem;color:#0f172a}table{border-collapse:collapse;min-width:1100px}th,td{padding:.8rem;border:1px solid #cbd5e1;vertical-align:top;text-align:left}main{overflow:auto}td{max-width:260px;overflow-wrap:anywhere}th{background:#e2e8f0}</style></head><body><h1>Passenger feedback review</h1><p>Private pilot feedback, most recent 100 entries. No driver identity is displayed.</p><main><table><thead><tr><th>Created</th><th>Rating</th><th>Useful</th><th>Easy</th><th>Relevant</th><th>Category</th><th>Requests</th><th>Improve</th><th>Comments</th><th>Campaign</th></tr></thead><tbody>${rows}</tbody></table></main></body></html>`,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"}});
 }catch{return new Response("Feedback review unavailable",{status:503,headers:{"Cache-Control":"no-store"}});}
}
