import type { Metadata } from "next";
import { loadQaPilotImpact } from "@/lib/rlgPilotImpactServer";
import { totalImpact, type ImpactRow } from "@/lib/rlgPilotImpact";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const metadata: Metadata = {
  title: "Pilot evidence overview | Rider Local Guide",
  robots: { index: false, follow: false },
};

function Metric({label,value,detail}:{label:string;value:number;detail:string}) {
  return <div className="rounded-2xl border border-slate-200 bg-white p-4">
    <p className="text-sm font-semibold text-slate-600">{label}</p>
    <p className="mt-2 text-3xl font-black tabular-nums text-emerald-950">{value.toLocaleString("en-US")}</p>
    <p className="mt-1 text-xs leading-5 text-slate-500">{detail}</p>
  </div>;
}

function Breakdown({rows,denominator}:{rows:readonly (readonly [string,number])[];denominator:number}) {
  return <dl className="space-y-3">
    {rows.map(([label,n])=><div key={label}>
      <div className="flex items-center justify-between gap-3 text-sm"><dt>{label}</dt><dd className="shrink-0 font-semibold tabular-nums">{n} / {denominator}</dd></div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true"><div className="h-full rounded-full bg-emerald-700" style={{width:denominator?100*n/denominator+"%":"0%"}}/></div>
    </div>)}
  </dl>;
}
function PassengerBreakdown({row}:{row:ImpactRow}) {
  if (!row.responses) return <p className="mt-3 text-sm text-slate-600">No voluntary survey responses yet.</p>;
  return <div className="mt-4 grid gap-6 md:grid-cols-2">
    <section><h3 className="mb-3 font-bold">Discovery</h3>
      <Breakdown denominator={row.responses} rows={[["New business",row.new_discoveries],["Learned something new",row.known_learned],["Already familiar",row.already_knew],["Not this time",row.not_this_time]]}/>
    </section>
    <section><h3 className="mb-3 font-bold">Self-reported intent</h3>
      <Breakdown denominator={row.responses} rows={[["Would consider visiting or contacting",row.visit_yes],["Maybe",row.visit_maybe],["No",row.visit_no],["Very useful",row.very_useful],["Would use the guide again",row.would_return]]}/>
    </section>
  </div>;
}

export default async function MerchantImpactPage() {
  const snapshot=await loadQaPilotImpact();
  return <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-950 sm:px-8">
    <div className="mx-auto max-w-6xl space-y-6">
      <a href="/internal/pilot-operations" className="inline-flex min-h-11 items-center text-sm font-bold text-emerald-900 underline">Back to pilot operations</a>
      <header className="rounded-3xl bg-emerald-950 p-6 text-white sm:p-9">
        <p className="text-sm font-semibold text-emerald-200">Disposable local QA · Internal only</p>
        <h1 className="mt-2 text-3xl font-black sm:text-4xl">Pilot evidence overview</h1>
        <p className="mt-3 max-w-2xl leading-6 text-emerald-100">Measure meaningful discovery without selling visibility. Synthetic QA observations only; never present them to merchants as actual pilot results.</p>
      </header>
      {snapshot.state==="disabled" ? <p className="rounded-xl border bg-white p-5">Impact reporting is disabled outside disposable local QA.</p> :
       snapshot.state==="unavailable" ? <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-5">Feedback storage is unavailable or incomplete. Metrics are not displayed.</p> :
       <SnapshotView rows={snapshot.rows}/>}
    </div>
  </main>;
}
function SnapshotView({rows}:{rows:ImpactRow[]}) {
  const guide=rows.find(r=>r.scope==="guide"), driver=rows.find(r=>r.scope==="driver");
  const businesses=rows.filter(r=>r.scope==="business");
  return <>
    {!rows.length && <p className="rounded-xl border bg-white p-4">No QA observations yet.</p>}
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Metric label="Raw QR scans" value={guide?.raw_scans??0} detail="Recorded scan events, not unique riders"/>
      <Metric label="Business outbound clicks" value={totalImpact(rows,"business","outbound_clicks")} detail="Recorded clicks, not visits or sales"/>
      <Metric label="Business survey responses" value={totalImpact(rows,"business","responses")} detail="Voluntary responses across businesses"/>
      <Metric label="Driver check-ins" value={driver?.responses??0} detail="Weekly submissions, not unique drivers"/>
    </div>
    <section className="rounded-2xl border bg-white p-5 sm:p-6">
      <h2 className="text-xl font-black">Guide-level feedback</h2>
      <p className="mt-1 text-sm text-slate-600">Overall discovery, kept separate from individual business feedback.</p>
      {guide ? <PassengerBreakdown row={guide}/> : <p className="mt-3 text-sm text-slate-600">No guide survey responses yet.</p>}
    </section>
    <section className="space-y-4">
      <h2 className="text-xl font-black">Business-specific impact</h2>
      <a className="font-semibold underline" href="/internal/merchant-impact">Open approved merchant reports and CSV downloads</a>
      <p className="text-sm text-slate-600">Historical business references do not imply present partnership or publication approval.</p>
      {!businesses.length && <p className="rounded-xl border bg-white p-4 text-sm">No business-specific observations yet.</p>}
      {businesses.map(row=><article key={row.business_slug} className="rounded-2xl border bg-white p-5 sm:p-6">
        <h3 className="break-words text-lg font-black">{row.business_slug}</h3>
        <p className="mt-1 text-sm text-slate-600">{row.outbound_clicks} recorded outbound clicks · {row.responses} voluntary business survey responses</p>
        <PassengerBreakdown row={row}/>
      </article>)}
    </section>
    <section className="rounded-2xl border bg-white p-5 sm:p-6">
      <h2 className="text-xl font-black">Driver feedback</h2>
      <p className="mb-4 mt-1 text-sm text-slate-600">Driver-reported observations, not passenger identity or verified purchases.</p>
      {driver?.responses ? <Breakdown denominator={driver.responses} rows={[["Observed voluntary interest",driver.driver_interest],["Would continue displaying the guide",driver.driver_continue],["Display needs improvement",driver.driver_improvement]]}/> : <p className="text-sm text-slate-600">No driver check-ins yet.</p>}
    </section>
    <p className="text-sm text-slate-600">No qualified-visit, purchase, revenue, commission, or payout figures are inferred. The report does not publish businesses or influence organic recommendations.</p>
  </>;
}
