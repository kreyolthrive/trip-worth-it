import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Founding Pilot Operations | Rider Local Guide",
  robots: { index: false, follow: false },
};

type Intake = { id: string; business_name: string; category: string; status: string; created_at: string; reviewed_business_id: string | null };
type Driver = { id: string; driver_slug: string; city: string | null; status: string };
type Business = { id: string; slug: string; business_name: string };

type Snapshot = { applications: Intake[]; drivers: Driver[]; approved: Business[]; error: string };

async function getSnapshot(): Promise<Snapshot> {
  const empty = (error: string): Snapshot => ({ applications: [], drivers: [], approved: [], error });
  // Basic-auth protected /internal route, isolated preview only.
  if (process.env.RLG_ENVIRONMENT !== "preview" || process.env.VERCEL || process.env.VERCEL_ENV === "production")
    return empty("Operational preview is disabled outside authorized isolated QA.");
  const base = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const preview = process.env.RLG_PREVIEW_SUPABASE_REF;
  const production = process.env.RLG_PRODUCTION_SUPABASE_REF;
  const local = process.env.RLG_LOCAL_POSTGREST_QA === "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA" &&
    !process.env.VERCEL && !process.env.VERCEL_ENV &&
    !!base && /^http:\/\/127\.0\.0\.1:[0-9]{2,5}$/.test(base) &&
    !!key && key.length >= 32 && process.env.RLG_LOCAL_POSTGREST_KEY === key;
  let hosted = false;
  try {
    hosted = !!base && !!key && !!preview && !!production &&
      preview !== production && preview !== "rodtivwdexjxkdgjgpbl" &&
      /^[a-z0-9]{20}$/.test(preview) && /^[a-z0-9]{20}$/.test(production) &&
      new URL(base).hostname === preview + ".supabase.co";
  } catch { return empty("Isolated preview configuration is invalid."); }
  if (!local && !hosted) return empty("No isolated preview data source configured.");

  const prefix = base! + (local ? "" : "/rest/v1");
  const read = async <T,>(table: string, query: string): Promise<T[]> => {
    const response = await fetch(prefix + "/" + table + "?" + query, {
      headers: { apikey: key!, Authorization: "Bearer " + key! },
      cache: "no-store", signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw new Error("unavailable");
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) throw new Error("unexpected response");
    return rows as T[];
  };
  try {
    // Contact information, QR tokens and credentials are deliberately excluded.
    const [applications, drivers, approved] = await Promise.all([
      read<Intake>("business_intake_leads", "select=id,business_name,category,status,created_at,reviewed_business_id&order=created_at.desc&limit=50"),
      read<Driver>("drivers", "select=id,driver_slug,city,status&order=created_at.desc&limit=50"),
      read<Business>("rlg_public_verified_businesses", "select=id,slug,business_name&limit=50"),
    ]);
    return { applications, drivers, approved, error: "" };
  } catch {
    return empty("The isolated pilot operations snapshot could not be loaded.");
  }
}

const driverChecklist = [
  "Confirm driver interest and working county",
  "Verify eligibility, consent and program terms",
  "Approve removable display and safe placement",
  "Assign QA-only placement; confirm revocation works",
  "Record feedback and issues without passenger personal data",
];
const businessChecklist = [
  "Review submitted application and confirm contact",
  "Independently verify business identity, address and service area",
  "Confirm listing description, website and permission to feature",
  "Record reviewer decision and evidence; reject unqualified applicants",
  "Verify passenger view only after approval and collect feedback",
];

export default async function PilotOperationsPage() {
  const { applications, drivers, approved, error } = await getSnapshot();
  const reviewed = applications.filter((a) => a.status === "reviewed");
  const pending = applications.filter((a) => a.status === "new");
  const approvedIds = new Set(approved.map((b) => b.id));
  const linkedApproved = reviewed.filter((a) => a.reviewed_business_id && approvedIds.has(a.reviewed_business_id));
  const activeDrivers = drivers.filter((d) => d.status === "active");
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-950">
      <div className="mx-auto max-w-6xl space-y-7">
        <header>
          <p className="text-xs font-black uppercase tracking-widest text-cyan-700">Internal / isolated QA only</p>
          <h1 className="mt-2 text-3xl font-black">Founding Pilot Operations</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-700">
            Recruitment targets: 5 drivers and 10 independently verified businesses in Miami-Dade and Broward.
            These counts show only the isolated QA database snapshot, not live enrollments. A successful test
            or an active synthetic driver is not a real recruited participant.
          </p>
        </header>
        {error && <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-4 font-semibold">{error}</p>}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ["Applications in QA", applications.length],
            ["Awaiting review", pending.length],
            ["Reviewed and published", linkedApproved.length],
            ["Active QA driver records", activeDrivers.length],
          ] as const).map(([label, value]) =>
            <div key={label} className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-3xl font-black">{value}</p><p className="mt-1 text-sm text-slate-600">{label}</p>
            </div>
          )}
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-xl font-black">Business application review queue</h2>
          <p className="mt-2 text-sm text-slate-600">Latest 50 records; no applicant contact information shown. Review and approval remain separate operator actions. This page cannot approve, reject or publish listings.</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead><tr className="border-b"><th className="py-3">Business</th><th>Category</th><th>Review status</th><th>Publication</th></tr></thead>
              <tbody>{applications.map((a) => <tr key={a.id} className="border-b">
                <td className="py-3 font-semibold">{a.business_name}</td><td>{a.category}</td>
                <td>{a.status}</td><td>{a.reviewed_business_id && approvedIds.has(a.reviewed_business_id) ? "Approved listing" : "Not approved"}</td>
              </tr>)}</tbody>
            </table>
            {!applications.length && <p className="py-5 text-sm text-slate-500">No application records in this isolated QA snapshot.</p>}
          </div>
        </section>
        <div className="grid gap-6 lg:grid-cols-2">
          {([["Driver readiness checklist", driverChecklist], ["Business readiness checklist", businessChecklist]] as const)
            .map(([heading, items]) => <section key={heading} className="rounded-xl border bg-white p-6">
              <h2 className="text-lg font-black">{heading}</h2>
              <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-6 text-slate-700">
                {items.map((item) => <li key={item}>{item}</li>)}
              </ol>
            </section>)}
        </div>
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
          <strong>Release gate:</strong> No real vehicle QR deployment, driver income promises, merchant charges
          or sharing of QA statistics as customer results. Hosted RLS and role privileges, complete migration
          replay, authenticated reviewer audit trails and consent controls still require sign-off.
        </section>
        <nav className="flex flex-wrap gap-3 text-sm font-bold">
          <a href="/internal/pilot-review-qa" className="rounded-lg border bg-white px-4 py-3">Disposable QA review decisions</a>
          <a href="/internal/placements" className="rounded-lg border bg-white px-4 py-3">QA placement inventory</a>
          <a href="/internal/pilot-impact" className="rounded-lg border bg-white px-4 py-3">QA pilot evidence overview</a>
          <a href="/internal/merchant-impact" className="rounded-lg border bg-white px-4 py-3">Approved merchant impact reports</a>
          <a href="/internal/qa-placement-evidence" className="rounded-lg border bg-white px-4 py-3">QA QR evidence</a>
          <a href="/business-pilot" className="rounded-lg border bg-white px-4 py-3">Business application</a>
          <a href="/driver-survey" className="rounded-lg border bg-white px-4 py-3">Driver feedback</a>
        </nav>
      </div>
    </main>
  );
}
