"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
const categories=["Food & Restaurants","Beauty/Barber","Auto/Mechanic","Tax/Legal","Care & Recovery","Events/Attractions","Shopping","Other"];
type YesNo = "" | "yes" | "no";
function FeedbackForm() {
 const search=useSearchParams();
 const [useful,setUseful]=useState<YesNo>(""),[easy,setEasy]=useState<YesNo>(""),[relevant,setRelevant]=useState<YesNo>("");
 const [rating,setRating]=useState(""),[category,setCategory]=useState(""),[requested,setRequested]=useState(""),[improvement,setImprovement]=useState(""),[comments,setComments]=useState("");
 const [website,setWebsite]=useState(""),[status,setStatus]=useState<"idle"|"saving"|"done"|"error">("idle"),[error,setError]=useState("");
 async function submit(e:FormEvent<HTMLFormElement>) {
  e.preventDefault();setStatus("saving");setError("");
  try {
   const response=await fetch("/api/feedback",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    useful:useful?useful==="yes":null,easy_to_use:easy?easy==="yes":null,relevant:relevant?relevant==="yes":null,
    rating:rating?Number(rating):null,category,requested_categories:requested,improvement,comments,website,
    driver:search.get("driver")||"",campaign:search.get("campaign")||search.get("utm_campaign")||""})});
   const data=await response.json();
   if(!response.ok)throw new Error(data.error||"Unable to submit feedback");
   setStatus("done");
  }catch(err){setError(err instanceof Error?err.message:"Unable to submit feedback");setStatus("error");}
 }
 const question=(label:string,value:YesNo,change:(v:YesNo)=>void)=><fieldset className="space-y-2"><legend className="text-sm font-bold text-slate-900">{label}</legend><div className="flex flex-wrap gap-2">{(["yes","no"] as const).map(v=><label key={v} className={`cursor-pointer rounded-xl border px-5 py-2 text-sm font-semibold ${value===v?"border-cyan-600 bg-cyan-50 text-cyan-900":"border-slate-200 bg-white text-slate-700"}`}><input className="sr-only" type="radio" name={label} checked={value===v} onChange={()=>change(v)}/>{v==="yes"?"Yes":"No"}</label>)}</div></fieldset>;
 if(status==="done")return <div role="status" className="rounded-[2rem] border border-emerald-200 bg-white p-8 text-center shadow-sm"><h2 className="text-2xl font-black">Thank you for helping improve the guide.</h2><p className="mt-3 text-slate-600">Your feedback has been saved. No account is needed.</p><Link href="/miami" className="mt-6 inline-block rounded-xl bg-slate-900 px-6 py-3 font-bold text-white">Back to the guide</Link></div>;
 return <form onSubmit={submit} className="space-y-6 rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
  {question("Did you find something useful on Rider Local Guide?",useful,setUseful)}
  {question("Was the guide easy to use?",easy,setEasy)}
  {question("Were the listed businesses relevant to your needs?",relevant,setRelevant)}
  <label className="block space-y-2"><span className="text-sm font-bold">What businesses, services, or categories would you like us to add?</span><textarea className="w-full rounded-xl border border-slate-300 p-3 text-sm" maxLength={500} rows={3} value={requested} onChange={e=>setRequested(e.target.value)} placeholder="What should we add?"/></label>
  <label className="block space-y-2"><span className="text-sm font-bold">What is one thing we should improve?</span><textarea className="w-full rounded-xl border border-slate-300 p-3 text-sm" maxLength={1000} rows={3} value={improvement} onChange={e=>setImprovement(e.target.value)}/></label>
  <div className="grid gap-4 sm:grid-cols-2"><label className="block space-y-2"><span className="text-sm font-bold">Optional rating</span><select className="w-full rounded-xl border border-slate-300 p-3" value={rating} onChange={e=>setRating(e.target.value)}><option value="">No rating</option>{[1,2,3,4,5].map(i=><option key={i} value={i}>{i} / 5</option>)}</select></label><label className="block space-y-2"><span className="text-sm font-bold">Optional category</span><select className="w-full rounded-xl border border-slate-300 p-3" value={category} onChange={e=>setCategory(e.target.value)}><option value="">No category</option>{categories.map(x=><option key={x}>{x}</option>)}</select></label></div>
  <label className="block space-y-2"><span className="text-sm font-bold">Anything else? (optional)</span><textarea className="w-full rounded-xl border border-slate-300 p-3 text-sm" maxLength={1000} rows={3} value={comments} onChange={e=>setComments(e.target.value)}/></label>
  <label aria-hidden="true" className="absolute -left-[9999px]">Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e=>setWebsite(e.target.value)}/></label>
  <p className="text-xs leading-5 text-slate-600">Feedback is optional. No name, phone number, or account is required. We store your responses and may associate them with a QR campaign or anonymous driver identifier. We use limited anti-spam data and do not publish individual responses. Please do not include personal or sensitive information in comments.</p>
  {status==="error"&&<p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
  <button disabled={status==="saving"} className="w-full rounded-xl bg-slate-900 px-5 py-3.5 font-bold text-white disabled:opacity-50">{status==="saving"?"Submitting...":"Send feedback"}</button>
 </form>;
}
export default function FeedbackPage(){return <main className="min-h-screen bg-[#f4f7fb] px-4 py-10 text-slate-950"><div className="mx-auto max-w-2xl"><Link className="text-sm font-bold text-cyan-800" href="/miami">← Rider Local Guide</Link><h1 className="mt-6 text-3xl font-black tracking-tight sm:text-4xl">Help us improve Rider Local Guide.</h1><p className="mb-8 mt-3 leading-7 text-slate-600">If you found this guide useful, or have an idea that could make it better, share your feedback.</p><Suspense fallback={<p>Loading feedback...</p>}><FeedbackForm/></Suspense></div></main>}
