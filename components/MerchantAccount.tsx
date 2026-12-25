"use client";
import {useState} from "react";
import type {MerchantImpact} from "@/lib/rlgMerchantImpact";
import type {MerchantWeeklySummary} from "@/lib/rlgMerchantCheckin";
type Report={entitlements:{plan:"community"|"growth"|"growth_pro";basicSummary:boolean;detailedAnalytics:boolean;growthTools:boolean};businessName:string;passenger:MerchantImpact;weekly:MerchantWeeklySummary};
export default function MerchantAccount(){
 const [report,setReport]=useState<Report|null>(null),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 async function act(action:"signin"|"signout"|"load",email="",password=""){
  setBusy(true);setMessage("");
  try{
   if(action!=="load"){
    const response=await fetch("/api/merchant-account",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(action==="signin"?{action,email,password}:{action}),cache:"no-store"});
    const result=await response.json();if(!response.ok){setReport(null);setMessage(result.error??"Account unavailable.");return;}
    if(action==="signout"){setReport(null);setMessage("Signed out.");return;}
   }
   const response=await fetch("/api/merchant-account",{cache:"no-store"});const result=await response.json();
   if(!response.ok){setReport(null);setMessage(result.error??"Report unavailable.");return;}
   setReport(result);
  }catch{setReport(null);setMessage("Connection unavailable. Please retry.");}finally{setBusy(false);}
 }
 return <section className="space-y-5 rounded-[2rem] border bg-white p-5 shadow-sm">
  {report?<><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-black">{report.businessName}</h2><button disabled={busy} onClick={()=>void act("signout")} className="rounded-xl border px-4 py-2 font-semibold">Sign out</button></div>
   <p className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-950">{report.entitlements.plan==="community"?"Community · Free pilot":"Growth tools"} — pilot reports remain free; no billing is enabled.</p>
   <p className="text-sm text-slate-600">Synthetic Preview · {report.passenger.window.start.slice(0,10)} to {report.passenger.window.end.slice(0,10)} (UTC, end exclusive).</p>
   <h3 className="font-bold">Passenger discovery</h3><div className="grid gap-3 sm:grid-cols-3">{[["Survey submissions",report.passenger.responses],["New discoveries",report.passenger.newDiscoveries+" of "+report.passenger.noveltyAnswered+" answered"],["Would visit or contact",report.passenger.intentYes+" of "+report.passenger.intentAnswered+" answered"]].map(([label,value])=><div key={label} className="rounded-xl bg-slate-50 p-4"><p className="text-sm">{label}</p><p className="mt-2 text-xl font-bold">{value}</p></div>)}</div>
   <h3 className="font-bold">Merchant weekly self-report</h3><p className="text-sm">{report.weekly.weeks} of {report.weekly.eligibleWeeks} complete weeks recorded.</p>
   <div className="grid gap-3 sm:grid-cols-3">{([["mentions","Customer mentions"],["visits","Reported visits"],["inquiries","Reported inquiries"]] as const).map(([key,label])=><div key={key} className="rounded-xl bg-slate-50 p-4"><p className="text-sm">{label}</p><p className="text-xl font-bold">{report.weekly[key].answeredWeeks?report.weekly[key].total:"No answers"}</p><p className="text-sm">{report.weekly[key].answeredWeeks} weeks answered</p></div>)}</div>
   <p>Satisfaction: {report.weekly.satisfaction.answeredWeeks?(report.weekly.satisfaction.total/report.weekly.satisfaction.answeredWeeks).toFixed(1)+" / 5":"No answers"}</p>
   <p className="text-sm">Continue: {report.weekly.continueIntent.answeredWeeks?report.weekly.continueIntent.yes+" yes · "+report.weekly.continueIntent.maybe+" maybe · "+report.weekly.continueIntent.no+" no":"No answers"}</p>
   <p className="text-sm">Subscribe: {report.weekly.subscribeIntent.answeredWeeks?report.weekly.subscribeIntent.yes+" yes · "+report.weekly.subscribeIntent.maybe+" maybe · "+report.weekly.subscribeIntent.no+" no":"No answers"}</p>
   <p className="text-sm text-slate-600">Merchant-reported outcomes may overlap; these are not verified visits, transactions, revenue or driver rewards. No billing is enabled.</p>
   <a className="inline-block rounded-xl bg-cyan-700 px-5 py-3 font-bold text-white" href="/api/merchant-account?format=csv">Download Preview report (CSV)</a>
   <button disabled={busy} onClick={()=>void act("load")} className="ml-3 rounded-xl border px-4 py-3 font-semibold">Refresh report</button>
  </>:<><h2 className="text-xl font-black">Sign in to your approved business account</h2><p className="text-sm text-slate-600">Only an independently verified merchant account can access its own business. No public registration is enabled.</p>
    <form className="space-y-4" onSubmit={event=>{event.preventDefault();const data=new FormData(event.currentTarget);const password=String(data.get("password")??"");event.currentTarget.reset();void act("signin",String(data.get("email")??""),password);}}>
    <label className="block font-semibold">Email<input name="email" className="mt-2 w-full rounded-xl border p-3" type="email" maxLength={254} autoComplete="username" required/></label>
    <label className="block font-semibold">Password<input name="password" className="mt-2 w-full rounded-xl border p-3" type="password" maxLength={256} autoComplete="current-password" required/></label>
    <button disabled={busy} className="w-full rounded-xl bg-cyan-700 p-3 font-bold text-white disabled:opacity-50">Sign in</button>
    </form><button disabled={busy} onClick={()=>void act("load")} className="font-semibold underline">Resume an existing session</button></>}
  {message&&<p role="status" className="rounded-xl bg-slate-100 p-3 text-sm font-semibold">{message}</p>}
 </section>;
}
