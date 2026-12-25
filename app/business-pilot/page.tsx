import BusinessPilotForm from "@/components/BusinessPilotForm";

export default function BusinessPilotPage() {
  return (
    <main className="min-h-screen bg-slate-100 px-4 py-10 text-slate-950">
      <div className="mx-auto max-w-4xl">
        <a
          href="/miami"
          className="inline-flex rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700"
        >
          Back to Miami Guide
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

        <section className="mt-8">
          <BusinessPilotForm />
        </section>
      </div>
    </main>
  );
}