"use client";

import { useState } from "react";
import type { NoveltyAnswer, IntentAnswer } from "@/lib/rlgDiscoveryFeedback";

const noveltyChoices = [["new","Yes, I didn’t know about this business."],["known_learned","I knew about it, but learned something new."],["not_this_time","Not this time."]] as const;
const intentChoices = [["yes","Yes"],["maybe","Maybe"],["no","No"]] as const;

export default function DiscoveryFeedback({businessSlug,businessName,previewOnly=false}:{businessSlug:string;businessName:string;previewOnly?:boolean}) {
  const [novelty,setNovelty] = useState<NoveltyAnswer|null>(null);
  const [intent,setIntent] = useState<IntentAnswer|null>(null);
  const [status,setStatus] = useState<"idle"|"saving"|"saved"|"duplicate"|"error"|"dismissed">("idle");
  async function submit() {
    if (previewOnly || status === "saving" || (!novelty && !intent)) return;
    setStatus("saving");
    try {
      const response = await fetch("/api/discovery/feedback",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({businessSlug,novelty,intent})});
      const data = await response.json();
      if (!response.ok || data.ok !== true || !["recorded","already_recorded"].includes(data.result)) throw new Error("Unconfirmed");
      setStatus(data.result === "recorded" ? "saved" : "duplicate");
    } catch { setStatus("error"); }
  }
  if (status === "dismissed") return null;
  if (status === "saved" || status === "duplicate") return <p role="status" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-950">{status === "saved" ? "Thank you. Your feedback was saved." : "Feedback for this place was already recorded in this QR session."}</p>;
  return <form className="mt-4 space-y-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4" onSubmit={event=>{event.preventDefault();void submit();}}>
    <p className="text-sm font-bold">Help us improve discovery · {businessName}</p>
    <p className="text-xs text-slate-600">{previewOnly ? "Try the questions below. Your selections are not sent or saved." : "Optional QA feedback. No name or contact details. This is not a purchase or reward."}</p>
    <fieldset disabled={status === "saving"}>
      <legend className="text-sm font-semibold">Did you discover somewhere new today?</legend>
      {noveltyChoices.map(([value,label])=><label key={value} className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="novelty" checked={novelty===value} onChange={()=>setNovelty(value)}/>{label}</label>)}
    </fieldset>
    <fieldset disabled={status === "saving"}>
      <legend className="text-sm font-semibold">Would you consider visiting or contacting this business?</legend>
      <div className="flex flex-wrap gap-4">{intentChoices.map(([value,label])=><label key={value} className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="intent" checked={intent===value} onChange={()=>setIntent(value)}/>{label}</label>)}</div>
    </fieldset>
    {status==="error" && <p role="alert" className="text-sm text-rose-800">We could not confirm your feedback. You can retry or skip.</p>}
    {!previewOnly && <div className="flex flex-wrap gap-3"><button type="submit" disabled={status==="saving"||(!novelty&&!intent)} className="min-h-11 rounded-full bg-emerald-950 px-4 text-sm font-bold text-white disabled:opacity-50">{status==="saving"?"Saving…":"Send feedback"}</button>
    <button type="button" disabled={status==="saving"} onClick={()=>setStatus("dismissed")} className="min-h-11 px-3 text-sm font-semibold text-emerald-900">Skip</button></div>}
  </form>;
}
