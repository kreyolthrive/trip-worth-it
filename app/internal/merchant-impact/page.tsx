import type { Metadata } from "next";
import { approvedImpactMerchants, logMerchantImpactFailure, readMerchantImpact } from "@/lib/rlgMerchantImpactServer";
import { merchantImpactDisclosure, pendingImpactMetrics } from "@/lib/rlgMerchantImpact";
import { responseRate } from "@/lib/rlgDiscoveryFeedback";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {title:"Merchant impact QA | Rider Local Guide",robots:{index:false,follow:false}};
export default async function MerchantImpactPage({searchParams}:{searchParams:Promise<{business?:string | string[]}>}) {
  const selected = (await searchParams).business;
  const merchants = await approvedImpactMerchants().catch(error=>{logMerchantImpactFailure("merchant-list",error);return null;});
  const evidence = typeof selected === "string" && merchants?.some(merchant=>merchant.slug===selected)
    ? await readMerchantImpact(selected).catch(error=>{logMerchantImpactFailure("merchant-report",error);return null;}) : null;
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-950">
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-[2rem] bg-slate-950 p-6 text-white">
        <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">Internal · Disposable QA only</p>
        <h1 className="mt-3 text-3xl font-black">Merchant discovery impact</h1>
        <p className="mt-3 text-sm leading-6 text-slate-200">{merchantImpactDisclosure} Do not share these results as customer performance.</p>
      </header>
      {merchants===null ? <p role="alert" className="rounded-xl bg-amber-50 p-4">Report data is unavailable outside authorized local QA, or the evidence could not be loaded.</p> :
        <section className="rounded-[2rem] border bg-white p-5">
          <h2 className="text-xl font-bold">Approved QA businesses</h2>
          {merchants.length===0 ? <p className="mt-3 text-sm text-slate-600">No currently approved businesses in this isolated run.</p> :
          <ul className="mt-3 flex flex-wrap gap-2">{merchants.map(merchant=><li key={merchant.slug}><a aria-current={selected===merchant.slug?"page":undefined} className="block rounded-xl border px-4 py-3 font-semibold hover:border-cyan-600" href={"/internal/merchant-impact?business="+encodeURIComponent(merchant.slug)}>{merchant.business_name}</a></li>)}</ul>}
        </section>}
      {selected && !evidence && merchants!==null && <p role="alert" className="rounded-xl bg-amber-50 p-4">The selected business is not currently approved or its complete evidence is unavailable.</p>}
      {evidence && <section className="space-y-4 rounded-[2rem] border bg-white p-5">
        <h2 className="text-2xl font-black">{evidence.merchant.business_name}</h2>
        <p className="text-sm text-slate-600">Rolling 30 days (UTC): {evidence.report.window.start} to {evidence.report.window.end} (exclusive). Current disposable run only.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-slate-50 p-4"><p className="text-sm">Survey submissions</p><p className="mt-2 text-3xl font-black">{evidence.report.responses}</p></div>
          <div className="rounded-xl bg-slate-50 p-4"><p className="text-sm">New discoveries</p><p className="mt-2 text-2xl font-black">{responseRate(evidence.report.newDiscoveries,evidence.report.noveltyAnswered)}</p><p className="text-sm">{`${evidence.report.newDiscoveries} of ${evidence.report.noveltyAnswered} answered`}</p></div>
          <div className="rounded-xl bg-slate-50 p-4"><p className="text-sm">Would visit or contact</p><p className="mt-2 text-2xl font-black">{responseRate(evidence.report.intentYes,evidence.report.intentAnswered)}</p><p className="text-sm">{`${evidence.report.intentYes} of ${evidence.report.intentAnswered} answered · ${evidence.report.intentMaybe} maybe`}</p></div>
        </div>
        <a className="inline-block rounded-xl bg-cyan-700 px-5 py-3 font-bold text-white" href={"/internal/api/merchant-impact?business="+encodeURIComponent(evidence.merchant.slug)}>Download current 30-day QA report (CSV)</a>
        <a className="block font-semibold underline" href={"/internal/merchant-check-ins?business="+encodeURIComponent(evidence.merchant.slug)}>View separately collected merchant weekly evidence</a>
        <p className="text-xs text-slate-600">The download refreshes the reporting window at export time.</p>
      </section>}
      <section className="rounded-[2rem] border bg-white p-5"><h2 className="text-lg font-bold">Evidence not collected in this report</h2><ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-700">{pendingImpactMetrics.map(metric=><li key={metric}>{metric}</li>)}</ul></section>
      <a className="block font-semibold underline" href="/internal/pilot-impact">Open all-run QA evidence (guide, business, driver)</a>
      <a className="font-semibold underline" href="/internal/discovery-feedback">Back to discovery feedback</a>
    </div>
  </main>;
}

