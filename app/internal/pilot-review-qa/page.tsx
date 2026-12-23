import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Local QA Business Review | Rider Local Guide",
  robots: { index: false, follow: false },
};

export default function PilotReviewQaPage() {
  const allowed = process.env.RLG_ENVIRONMENT === "preview" &&
    !process.env.VERCEL && !process.env.VERCEL_ENV &&
    process.env.RLG_LOCAL_POSTGREST_QA === "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA" &&
    !!process.env.SUPABASE_URL &&
    /^http:\/\/127\.0\.0\.1:[0-9]{2,5}\/?$/.test(process.env.SUPABASE_URL);
  return <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-950">
    <div className="mx-auto max-w-2xl">
      <p className="text-xs font-bold uppercase tracking-wider text-cyan-700">Internal / disposable localhost QA</p>
      <h1 className="mt-2 text-3xl font-black">Merchant review decisions</h1>
      <p className="mt-3 text-sm leading-6 text-slate-700">
        This screen is only for synthetic, disposable local testing. A reviewed
        application is not approved for passenger publication; separate independently
        verified evidence is required. Decisions are audited and may not be replayed.
      </p>
      {allowed ? <p role="alert" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">QA decisions require a signed, short-lived test-harness operator identity and active database membership. Browser manual review is disabled until a verified identity provider is integrated. Use the isolated HTTP QA runner to exercise the audited decision flow.</p> :
        <p role="alert" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
          QA review actions are unavailable outside disposable localhost.
        </p>}
      <a href="/internal/pilot-operations" className="mt-6 inline-block text-sm font-bold underline">
        Return to pilot operations
      </a>
    </div>
  </main>;
}
