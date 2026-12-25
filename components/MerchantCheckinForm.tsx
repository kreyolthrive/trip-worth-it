"use client";
import {useState} from "react";
import type {MerchantAnswers,MerchantIntent} from "@/lib/rlgMerchantCheckin";
import {merchantCheckinDisclosure} from "@/lib/rlgMerchantCheckin";
const empty:MerchantAnswers={mentions:null,visits:null,inquiries:null,satisfaction:null,continueIntent:null,subscribeIntent:null};
const numberQuestions=[["mentions","Customers who mentioned Rider Local Guide"],["visits","Visits reported by your business as coming through Rider Local Guide"],["inquiries","Inquiries reported by your business as coming through Rider Local Guide"]] as const;
export default function MerchantCheckinForm(){
  const [token,setToken]=useState("");const [merchant,setMerchant]=useState<{businessName:string;weekStart:string}|null>(null);
  const [answers,setAnswers]=useState<MerchantAnswers>(empty);const [message,setMessage]=useState("");const [busy,setBusy]=useState(false);const [done,setDone]=useState(false);
  async function act(action:"inspect"|"submit"){
    setBusy(true);setMessage("");
    try{
      const response=await fetch("/api/merchant-check-in",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify(action==="inspect"?{action}:{action,answers}),cache:"no-store"});
      const data=await response.json();
      if(!response.ok){setMessage(typeof data.error==="string"?data.error:"Check-in could not be confirmed.");return;}
      if(action==="inspect" && typeof data.businessName==="string" && typeof data.weekStart==="string")setMerchant(data);
      else if(action==="submit" && data.ok===true){setDone(true);setToken("");setMessage("Your QA check-in was recorded.");}
      else setMessage("Check-in could not be confirmed.");
    }catch{setMessage("Connection unavailable. Please retry.");}finally{setBusy(false);}
  }
  return <section className="space-y-5 rounded-[2rem] border bg-white p-5 shadow-sm">
    {!merchant&&!done&&<form className="space-y-4" onSubmit={e=>{e.preventDefault();void act("inspect");}}>
      <label className="block font-semibold" htmlFor="merchant-invite">Private QA invitation code</label>
      <input id="merchant-invite" className="w-full rounded-xl border p-3" type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} minLength={43} maxLength={43} required/>
      <button className="w-full rounded-xl bg-cyan-700 p-3 font-bold text-white disabled:opacity-50" disabled={busy||token.length!==43}>Verify invitation</button>
    </form>}
    {merchant&&!done&&<form className="space-y-5" onSubmit={e=>{e.preventDefault();void act("submit");}}>
      <div><h2 className="text-xl font-black">{merchant.businessName}</h2><p className="mt-1 text-sm">Completed week beginning {merchant.weekStart} (Monday, UTC).</p></div>
      <p className="text-sm text-slate-600">Enter 0 only if you recorded zero. Leave a question blank if you did not track it. Counts may overlap.</p>
      {numberQuestions.map(([key,label])=><label key={key} className="block text-sm font-semibold">{label}<input className="mt-2 w-full rounded-xl border p-3" type="number" min={0} max={10000} step={1} value={answers[key]??""} onChange={e=>setAnswers(a=>({...a,[key]:e.target.value===""?null:Number(e.target.value)}))}/></label>)}
      <label className="block text-sm font-semibold">How satisfied are you with Rider Local Guide?<select className="mt-2 w-full rounded-xl border p-3" value={answers.satisfaction??""} onChange={e=>setAnswers(a=>({...a,satisfaction:e.target.value===""?null:Number(e.target.value)}))}><option value="">Prefer not to answer</option>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n} — {["","Very dissatisfied","Dissatisfied","Neutral","Satisfied","Very satisfied"][n]}</option>)}</select></label>
      {([["continueIntent","Would you continue participating?"],["subscribeIntent","If Rider Local Guide demonstrates value, would you consider subscribing?"]] as const).map(([key,label])=><label key={key} className="block text-sm font-semibold">{label}<select className="mt-2 w-full rounded-xl border p-3" value={answers[key]??""} onChange={e=>setAnswers(a=>({...a,[key]:e.target.value===""?null:e.target.value as MerchantIntent}))}><option value="">Prefer not to answer</option><option value="yes">Yes</option><option value="maybe">Maybe</option><option value="no">No</option></select></label>)}
      <p className="text-sm text-slate-600">{merchantCheckinDisclosure}</p>
      <button type="submit" className="w-full rounded-xl bg-cyan-700 p-3 font-bold text-white disabled:opacity-50" disabled={busy||Object.values(answers).every(v=>v===null)}>Submit weekly QA check-in</button>
    </form>}
    {message&&<p role={done?"status":"alert"} className="rounded-xl bg-slate-100 p-3 text-sm font-semibold">{message}</p>}
  </section>;
}
