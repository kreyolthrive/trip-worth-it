import type {Metadata} from "next";
import BusinessNominationForm from "@/components/BusinessNominationForm";
import {nominationConfig} from "@/lib/rlgBusinessNominationServer";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Nominate a local business | Rider Local Guide",robots:{index:false,follow:false}};
export default function NominatePage(){
 return <main className="min-h-screen bg-[#f6f4ee] px-4 py-8 text-slate-950"><div className="mx-auto max-w-xl space-y-5">
  <a href="/discover" className="font-bold text-emerald-900 underline">Back to discovery</a>
  <header className="rounded-[2rem] bg-emerald-950 p-6 text-white"><h1 className="text-3xl font-black">Know a remarkable local business?</h1><p className="mt-3 leading-7">Help us discover independent businesses that deliver exceptional experiences. A nomination is free and does not guarantee approval.</p></header>
  {nominationConfig()?<><p className="text-sm font-semibold text-amber-900">Isolated Preview — use synthetic test businesses only.</p><BusinessNominationForm/></>:<p role="status" className="rounded-xl border bg-white p-5">Community nominations are not open yet. We are preparing the South Florida pilot.</p>}
 </div></main>;
}
