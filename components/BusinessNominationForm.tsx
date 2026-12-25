"use client";
import {useState} from "react";
import {nominationCategories} from "@/lib/rlgBusinessNomination";
export default function BusinessNominationForm(){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const field="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-3";
 return <form className="space-y-4 rounded-[2rem] border border-slate-200 bg-white p-5" onSubmit={async event=>{
  event.preventDefault();const form=event.currentTarget;setBusy(true);setMessage("");
  try{const response=await fetch("/api/business-nominations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
   if(response.status===202){setMessage("Thank you. Your nomination was received for independent review; it is not published.");form.reset();}
   else{const result=await response.json();setMessage(result.error??"Could not submit. Please retry.");}
  }catch{setMessage("Connection unavailable. Please retry.");}finally{setBusy(false);}
 }}>
  <label className="block font-semibold">Business name<input name="businessName" required maxLength={140} className={field}/></label>
  <label className="block font-semibold">City<input name="city" required maxLength={100} className={field}/></label>
  <label className="block font-semibold">County<select name="county" className={field} required><option value="">Select county</option><option>Miami-Dade</option><option>Broward</option></select></label>
  <label className="block font-semibold">Category<select name="category" className={field} required><option value="">Select category</option>{nominationCategories.map(c=><option key={c}>{c}</option>)}</select></label>
  <label className="block font-semibold">Public website or business page<input name="publicWebsite" type="url" required maxLength={500} placeholder="https://..." className={field}/></label>
  <label className="block font-semibold">Why is this business worth discovering?<textarea name="reason" required minLength={20} maxLength={600} rows={4} className={field}/></label>
  <p className="text-sm text-slate-600">Use public business information only. Do not include personal contact details, private trip details, or sensitive information.</p>
  <button type="submit" disabled={busy} className="w-full rounded-xl bg-emerald-900 px-5 py-3 font-bold text-white disabled:opacity-50">{busy?"Submitting…":"Nominate a business"}</button>
  {message&&<p role="status" className="rounded-xl bg-slate-100 p-3 text-sm">{message}</p>}
 </form>;
}
