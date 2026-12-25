import type {Metadata} from "next";
import {merchantAccountConfig} from "@/lib/rlgMerchantAccountServer";
import MerchantAccount from "@/components/MerchantAccount";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Merchant account | Rider Local Guide",robots:{index:false,follow:false}};
export default function MerchantAccountPage(){
 const enabled=!!merchantAccountConfig();
 return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-950"><div className="mx-auto max-w-4xl space-y-5">
  <header className="rounded-[2rem] bg-slate-950 p-6 text-white"><p className="text-sm font-bold text-cyan-300">Rider Local Guide · Isolated Preview</p><h1 className="mt-2 text-3xl font-black">Your merchant account</h1><p className="mt-3 text-sm text-slate-200">Understand how passengers discover your business. Preview evidence is synthetic and is not customer performance.</p></header>
  {enabled?<MerchantAccount/>:<p role="status" className="rounded-xl border bg-white p-5">Merchant sign-in is not enabled in this environment.</p>}
  <a href="/business-pilot" className="font-semibold underline">Learn about the business pilot</a>
 </div></main>;
}
