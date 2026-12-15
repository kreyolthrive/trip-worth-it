"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
export default function PassengerFeedbackInvite(){
 const search=useSearchParams(),params=new URLSearchParams();
 const driver=search.get("driver"),campaign=search.get("utm_campaign");
 if(driver) params.set("driver",driver);
 if(campaign) params.set("campaign",campaign);
 return <aside className="mx-auto my-8 max-w-6xl rounded-[2rem] border border-cyan-100 bg-white p-6 shadow-sm sm:p-8"><h2 className="text-xl font-black text-slate-900">Help us improve Rider Local Guide.</h2><p className="mt-2 text-sm leading-6 text-slate-600">If you found this guide useful, or have an idea that could make it better, share your feedback.</p><Link className="mt-4 inline-block rounded-xl bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800" href={`/feedback${params.size?"?"+params.toString():""}`}>Share Feedback</Link></aside>;
}
