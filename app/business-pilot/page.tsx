import {excellenceCriteria, qualificationThreshold} from "@/lib/rlgLocalExcellence";
import {merchantPlans} from "@/lib/rlgMerchantEntitlements";
import BusinessPilotForm from "@/components/BusinessPilotForm";

export default function BusinessPilotPage() {
  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10 text-slate-950">
      <div className="mx-auto max-w-4xl">
        <a
          href="/discover"
          className="inline-flex rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700"
        >
          Back to local discovery
        </a>

        <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-cyan-700">
            Founding Business Partners · Miami-Dade & Broward
          </p>

          <h1 className="mt-4 text-4xl font-black tracking-tight text-slate-950">
            Exceptional businesses deserve exceptional visibility, regardless of their marketing budget.
          </h1>

          <p className="mt-4 text-base leading-7 text-slate-600">
            We are inviting independent businesses across Miami-Dade and
            Broward County to express interest in a local-discovery pilot.
            Passengers can explore approved listings through a simple QR guide,
            without installing an app.
          </p>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            Submitting this form does not automatically publish your business.
            Every listing requires independent review and approval. Pilot
            participation does not guarantee leads, visits, or sales.
            No paid placement or transaction commission is activated by applying.
          </p>
        </section>

        <section className="mt-8 rounded-[2rem] bg-emerald-950 p-6 text-white">
          <h2 className="text-2xl font-black">Visibility should be earned, not bought.</h2>
          <p className="mt-3 leading-7 text-emerald-50">Behind remarkable small businesses are founders who see more than money: they see purpose, craft and the opportunity to serve. We champion their work, regardless of the size of their advertising budget.</p>
          <p className="mt-3 text-emerald-50">Qualified businesses can join for free. Paid growth tools will never determine organic discovery eligibility or ranking.</p>
        </section>
        <section className="mt-8 rounded-[2rem] border bg-white p-6">
          <h2 className="text-2xl font-black">How we select businesses</h2>
          <p className="mt-2 text-slate-600">Discover → Verify → Evaluate → Tell their story → Approve → Review regularly.</p>
          <ul className="mt-4 divide-y">{excellenceCriteria.map(c=><li key={c.key} className="flex justify-between gap-4 py-3"><span>{c.label}</span><strong>{c.weight}%</strong></li>)}</ul>
          <p className="mt-3 text-sm text-slate-600">The proposed {qualificationThreshold}/100 threshold requires independent evidence, current operating and ownership checks, applicable credentials, merchant consent and human approval. A score alone never publishes a business.</p>
          <a href="/nominate" className="mt-4 inline-block font-bold text-emerald-900 underline">Nominate a business for review</a>
        </section>
        <section className="mt-8">
          <h2 className="mb-3 text-2xl font-black">Apply for free discovery</h2>
          <BusinessPilotForm />
        </section>
        <section className="mt-8">
          <h2 className="text-2xl font-black">Free discovery. Optional growth tools.</h2>
          <p className="mt-2 mb-4 text-sm text-slate-600">Pilot participation is free. Paid plans are proposed, not available to purchase.</p>
          <div className="grid gap-4 sm:grid-cols-3">{merchantPlans.map(plan=><article key={plan.id} className="rounded-2xl border bg-white p-5">
            <h3 className="text-lg font-black">{plan.name}</h3><p className="mt-2 text-2xl font-bold">{'$'}{plan.monthlyUsd}<span className="text-sm font-normal"> / month</span></p>
            <p className="mt-2 text-sm font-semibold text-slate-600">{plan.id==="community"?"Free qualified listing":"Proposed · not available"}</p>
            <ul className="mt-4 list-disc space-y-2 pl-4 text-sm">{plan.features.map(feature=><li key={feature}>{feature}</li>)}</ul>
          </article>)}</div>
        </section>
      </div>
    </main>
  );
}
