"use client";
import { useState, type FormEvent } from "react";
import { DRIVER_QUESTIONS, PASSENGER_QUESTIONS, type FeedbackKind } from "@/lib/rlgPilotFeedback";

type Props = { kind: FeedbackKind; businesses?: {slug:string;name:string}[]; initialBusinessSlug?: string; previewOnly?:boolean };
export default function PilotFeedbackForm({kind,businesses=[],initialBusinessSlug="",previewOnly=false}: Props) {
  const questions = kind === "passenger" ? PASSENGER_QUESTIONS : DRIVER_QUESTIONS;
  const selectedBusiness = kind === "passenger" && businesses.some(b => b.slug === initialBusinessSlug) ? initialBusinessSlug : "";
  const [open,setOpen] = useState(kind === "driver" || !!selectedBusiness);
  const [answers,setAnswers] = useState<Record<string,string>>({});
  const [slug,setSlug] = useState(selectedBusiness);
  const [invitation,setInvitation] = useState("");
  const [busy,setBusy] = useState(false);
  const [saved,setSaved] = useState(false);
  const [message,setMessage] = useState("");
  const ready = questions.every(q=>!!answers[q.key]) && (kind === "passenger" || invitation.trim().length > 0);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (previewOnly || busy || !ready || saved) return;
    setBusy(true);setMessage("");
    try {
      const response = await fetch("/api/pilot-feedback",{method:"POST",headers:{"Content-Type":"application/json",...(kind === "driver" ? {Authorization:"Bearer "+invitation.trim()} : {})},body:JSON.stringify({kind,answers,businessSlug:slug||null})});
      const result = await response.json();
      if(response.status===201 && result.recorded===true){setSaved(true);setInvitation("");}
      setMessage(typeof result.message === "string" ? result.message : "Feedback could not be saved.");
    } catch {setMessage("Feedback could not be saved. Please try again.");}
    finally {setBusy(false);}
  }
  return <section aria-label={kind === "passenger" ? "Discovery feedback" : "Driver check-in"} className="mt-8 rounded-3xl border border-emerald-200 bg-white p-5 text-slate-950 sm:p-6">
    <p className="text-xs font-bold uppercase tracking-wide text-emerald-700">{previewOnly ? "Survey preview only · Responses are not saved" : "Optional · Disposable QA only"}</p>
    <h2 className="mt-2 text-xl font-black">{kind === "passenger" ? "Did you discover something new?" : "Your weekly driver check-in"}</h2>
    <p className="mt-2 text-sm leading-6 text-slate-600">{kind === "passenger" ? "Help improve local discovery. Your answers are voluntary and do not establish a purchase." : "Share observations, not passenger identities or private trip details. No payouts or earnings claims."}</p>
    {!open ? <button type="button" onClick={()=>setOpen(true)} className="mt-4 min-h-11 rounded-full bg-emerald-950 px-5 py-2 font-bold text-white">Share feedback</button> : saved ? <p role="status" className="mt-4 font-bold text-emerald-800">{message}</p> : <form className="mt-5 space-y-5" onSubmit={submit}>
      {kind === "driver" && <label className="block text-sm font-bold">Private weekly QA invitation<input type="password" autoComplete="off" required value={invitation} onChange={e=>setInvitation(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3"/></label>}
      {kind === "passenger" && businesses.length>0 && <label className="block text-sm font-bold">What are you giving feedback about?<select value={slug} onChange={e=>{setSlug(e.target.value);setAnswers({});setMessage("");}} className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 px-3"><option value="">The guide overall</option>{businesses.map(b=><option key={b.slug} value={b.slug}>{b.name}</option>)}</select></label>}
      {questions.map(q=><fieldset key={q.key} className="space-y-2"><legend className="text-sm font-bold">{q.label}</legend><div className="flex flex-wrap gap-2">{q.options.map(([value,label])=><label key={value} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm ${answers[q.key]===value?"border-emerald-800 bg-emerald-50":"border-slate-200"}`}><input type="radio" required name={q.key} value={value} checked={answers[q.key]===value} onChange={()=>setAnswers(old=>({...old,[q.key]:value}))}/>{label}</label>)}</div></fieldset>)}
      {!previewOnly && <button type="submit" disabled={!ready||busy} className="min-h-11 rounded-full bg-emerald-950 px-5 py-2 font-bold text-white disabled:opacity-50">{busy?"Saving…":"Submit QA feedback"}</button>}
      {kind === "passenger" && <button type="button" className="ml-3 min-h-11 text-sm font-bold text-slate-600" onClick={()=>setOpen(false)}>Skip</button>}
      {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
    </form>}
  </section>;
}
