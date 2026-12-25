import type { Metadata } from "next";
import { discoveryFeedbackConfig, readDiscoveryFeedbackSummary } from "@/lib/rlgDiscoveryFeedbackServer";
import { responseRate } from "@/lib/rlgDiscoveryFeedback";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {title:"Discovery feedback QA | Rider Local Guide",robots:{index:false,follow:false}};
export default async function DiscoveryFeedbackReport() {
  const config = discoveryFeedbackConfig();
  const summary = config ? await readDiscoveryFeedbackSummary(config).catch(()=>null) : null;
  return <main className="mx-auto max-w-4xl space-y-5 p-6 text-slate-950">
    <h1 className="text-3xl font-black">Meaningful discovery · QA feedback</h1>
    <p className="text-sm text-slate-600">Current disposable QA run only. Voluntary self-reports, not unique passengers, verified visits, transactions, or driver rewards. Each question uses its own answered-response denominator.</p>
    {!summary ? <p role="alert" className="rounded-xl bg-amber-50 p-4">Feedback storage is unavailable or not enabled in this environment.</p> : <>
      <p className="rounded-xl bg-emerald-50 p-4 font-bold">Recorded feedback submissions: {summary.responses}</p>
      <section className="rounded-xl border p-4">
        <h2 className="text-xl font-bold">New business discovery</h2>
        <p className="mt-2 text-2xl font-black">{responseRate(summary.new_business,summary.novelty_answered)}</p>
        <p className="text-sm">{summary.new_business} new / {summary.novelty_answered} answered</p>
        <p className="mt-2 text-sm">{summary.known_learned} knew it but learned something new · {summary.not_this_time} not this time · {summary.responses-summary.novelty_answered} skipped</p>
      </section>
      <section className="rounded-xl border p-4">
        <h2 className="text-xl font-bold">Would consider visiting or contacting</h2>
        <p className="mt-2 text-2xl font-black">{responseRate(summary.intent_yes,summary.intent_answered)}</p>
        <p className="text-sm">{summary.intent_yes} yes / {summary.intent_answered} answered</p>
        <p className="mt-2 text-sm">{summary.intent_maybe} maybe · {summary.intent_no} no · {summary.responses-summary.intent_answered} skipped</p>
      </section>
    </>}
    <nav className="flex flex-wrap gap-4"><a className="text-sm font-bold underline" href="/internal/merchant-impact">Individual merchant impact and 30-day exports</a><a className="text-sm font-bold underline" href="/internal/pilot-metrics">Back to pilot metrics</a></nav>
  </main>;
}

