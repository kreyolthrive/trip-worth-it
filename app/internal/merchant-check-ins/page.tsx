import type {Metadata} from "next";
import {approvedImpactMerchants} from "@/lib/rlgMerchantImpactServer";
import {readMerchantWeeklyEvidence} from "@/lib/rlgMerchantCheckinServer";
import {merchantCheckinDisclosure} from "@/lib/rlgMerchantCheckin";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Merchant weekly evidence | Rider Local Guide",robots:{index:false,follow:false}};
export default async function MerchantWeeklyPage({searchParams}:{searchParams:Promise<{business?:string|string[]}>}){
  const selected=(await searchParams).business;
  const merchants=await approvedImpactMerchants().catch(()=>null);
  const evidence=typeof selected==="string"&&merchants?.some(m=>m.slug===selected)?await readMerchantWeeklyEvidence(selected).catch(()=>null):null;
  const s=evidence?.summary;
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-950"><div className="mx-auto max-w-4xl space-y-5">
    <header className="rounded-[2rem] bg-slate-950 p-6 text-white"><p className="text-cyan-300 font-bold text-sm">Internal · Disposable QA only</p><h1 className="mt-2 text-3xl font-black">Merchant weekly evidence</h1><p className="mt-3 text-sm">{merchantCheckinDisclosure}</p></header>
    {merchants===null?<p role="alert" className="rounded-xl bg-amber-50 p-4">Merchant reports are unavailable.</p>:<section className="rounded-[2rem] border bg-white p-5"><h2 className="font-bold">Approved QA businesses</h2>{merchants.length===0&&<p>No approved QA businesses.</p>}<ul className="mt-3 flex flex-wrap gap-3">{merchants.map(m=><li key={m.slug}><a className="block rounded-xl border px-4 py-3 font-semibold" href={"/internal/merchant-check-ins?business="+encodeURIComponent(m.slug)}>{m.business_name}</a></li>)}</ul></section>}
    {selected&&!evidence&&<p role="alert" className="rounded-xl bg-amber-50 p-4">The selected business or its complete weekly evidence is unavailable.</p>}
    {evidence&&s&&<section className="space-y-4 rounded-[2rem] border bg-white p-5"><h2 className="text-2xl font-black">{evidence.merchant.business_name}</h2>
      <p className="text-sm">{`Submitted weeks: ${s.weeks} of ${s.eligibleWeeks} complete UTC weeks wholly inside the rolling 30-day window. Partial weeks are excluded.`}</p>
      <div className="grid gap-3 sm:grid-cols-3">{([["mentions","Customer mentions"],["visits","Merchant-reported visits"],["inquiries","Merchant-reported inquiries"]] as const).map(([k,label])=><div key={k} className="rounded-xl bg-slate-50 p-4"><p className="text-sm">{label}</p><p className="text-2xl font-black">{s[k].answeredWeeks?s[k].total:"No answers"}</p><p className="text-sm">{`${s[k].answeredWeeks} weeks answered`}</p></div>)}</div>
      <p className="rounded-xl bg-slate-50 p-4">{`Satisfaction: ${s.satisfaction.answeredWeeks?(s.satisfaction.total/s.satisfaction.answeredWeeks).toFixed(1)+" / 5":"No answers"} · ${s.satisfaction.answeredWeeks} weeks answered`}</p>
      {([["continueIntent","Continue participating"],["subscribeIntent","Consider subscribing"]] as const).map(([key,label])=><div key={key} className="rounded-xl bg-slate-50 p-4"><h3 className="font-bold">{label}</h3><p>{s[key].answeredWeeks?`${s[key].yes} yes · ${s[key].maybe} maybe · ${s[key].no} no · ${s[key].answeredWeeks} weeks answered`:"No answers"}</p></div>)}
      <a className="inline-block rounded-xl bg-cyan-700 px-5 py-3 font-bold text-white" href={"/internal/api/merchant-check-ins?business="+encodeURIComponent(evidence.merchant.slug)}>Download weekly evidence CSV</a>
    </section>}
    <a className="font-semibold underline" href="/internal/merchant-impact">Back to passenger discovery impact</a>
  </div></main>;
}
