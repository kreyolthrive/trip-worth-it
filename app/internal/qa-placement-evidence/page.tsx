import type { Metadata } from "next";
import {
  summarizeQaPlacementEvidence,
  type PlacementEvidenceRow,
} from "@/lib/rlgPilotEvidence";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "QA Placement Evidence | Rider Local Guide",
  robots: { index: false, follow: false },
};

const EMPTY: PlacementEvidenceRow[] = [];

async function loadQaEvidence(): Promise<{ rows: PlacementEvidenceRow[]; error: string }> {
  // This report is limited to the isolated preview. The /internal middleware
  // authenticates operators; the service key never reaches browser code.
  if (process.env.RLG_ENVIRONMENT !== "preview" || process.env.VERCEL_ENV === "production") {
    return { rows: EMPTY, error: "QA evidence report is unavailable outside isolated preview." };
  }
  const ref = process.env.RLG_PREVIEW_SUPABASE_REF;
  const prod = process.env.RLG_PRODUCTION_SUPABASE_REF;
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!ref || !prod || ref === prod || ref === "rodtivwdexjxkdgjgpbl" ||
      !/^[a-z0-9]{20}$/.test(ref) || !/^[a-z0-9]{20}$/.test(prod) ||
      !base || !key) {
    return { rows: EMPTY, error: "Isolated preview configuration is missing." };
  }
  try {
    if (new URL(base).hostname !== ref + ".supabase.co") {
      return { rows: EMPTY, error: "Report requires a dedicated preview Supabase project." };
    }
    const query = new URLSearchParams({
      select: "id,placement_id,assignment_id,driver_id,event_type,is_qa,test_run_id,business_slug,occurred_at",
      is_qa: "eq.true",
      order: "occurred_at.desc",
      limit: "200",
    });
    const response = await fetch(base + "/rest/v1/rlg_placement_events?" + query, {
      headers: { apikey: key, Authorization: "Bearer " + key },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.error("[rlg:qa-evidence] read failed", response.status);
      return { rows: EMPTY, error: "QA placement evidence could not be loaded." };
    }
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error("Unexpected QA evidence response");
    return { rows: rows as PlacementEvidenceRow[], error: "" };
  } catch {
    console.error("[rlg:qa-evidence] read unavailable");
    return { rows: EMPTY, error: "QA placement evidence is temporarily unavailable." };
  }
}

export default async function QaPlacementEvidencePage() {
  const { rows, error } = await loadQaEvidence();
  const summary = summarizeQaPlacementEvidence(rows);
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-950">
      <div className="mx-auto max-w-5xl space-y-6">
        <header>
          <p className="text-xs font-black uppercase tracking-widest text-cyan-700">Internal · isolated QA only</p>
          <h1 className="mt-2 text-3xl font-black">Server-recorded QR placement evidence</h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-700">
            The latest 200 QA-tagged placement records, if available. Counts below are
            generated from stored server-side placement evidence and are not the
            legacy public event stream. This report is a testing diagnostic, not
            a measure of real passengers, unique customers, eligible driver earnings,
            business conversions, or completed transactions.
          </p>
        </header>
        {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 font-semibold text-rose-900">{error}</p> : null}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["QA scan events", summary.scanned],
            ["QA outbound clicks", summary.outbound],
            ["Assignments in sample", summary.assignments],
            ["Placements in sample", summary.placements],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-3xl font-black">{value}</p>
              <p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-600">{label}</p>
            </div>
          ))}
        </section>
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-950">
          <p className="font-black">Not approved for merchant or driver reporting</p>
          <p className="mt-2">
            Only QA-tagged events with a test-run identifier and recognized
            event type are counted. The sample is capped at 200; it is not
            comprehensive. Physical vehicle placement and passenger identities
            are not independently verified here. Excluded records in sample: {summary.excluded}.
          </p>
          <p className="mt-2">Last included QA event: {summary.lastEvent ?? "None"}.</p>
        </section>
        <a href="/internal/pilot-metrics" className="inline-flex rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-bold">
          Open legacy event diagnostics
        </a>
      </div>
    </main>
  );
}
