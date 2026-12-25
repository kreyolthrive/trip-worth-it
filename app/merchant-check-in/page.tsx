import type {Metadata} from "next";
import {discoveryFeedbackConfig} from "@/lib/rlgDiscoveryFeedbackServer";
import MerchantCheckinForm from "@/components/MerchantCheckinForm";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Merchant weekly check-in | Rider Local Guide",robots:{index:false,follow:false}};
export default function MerchantCheckinPage(){
  const enabled=!!discoveryFeedbackConfig();
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-950"><div className="mx-auto max-w-xl space-y-5">
    <header className="rounded-[2rem] bg-slate-950 p-6 text-white"><p className="text-sm font-bold text-cyan-300">Rider Local Guide · Disposable QA only</p><h1 className="mt-2 text-3xl font-black">Merchant weekly check-in</h1><p className="mt-3 text-sm text-slate-200">Help evaluate how local discovery supports your business. No customer names, contact details or sales amounts are requested.</p></header>
    {enabled?<MerchantCheckinForm/>:<p className="rounded-xl bg-amber-50 p-4" role="status">Private merchant check-ins are not enabled in this environment.</p>}
  </div></main>;
}
