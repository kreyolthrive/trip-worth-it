import type { Metadata } from "next";
import { verifyOutboundProof } from "@/lib/rlgProof";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Outbound Referral Evidence | Rider Local Guide",
  robots: { index: false, follow: false },
};

type PilotEvent = {
  id: string;
  business_slug: string | null;
  driver_slug: string | null;
  category: string | null;
  created_at: string;
  metadata: Record<string, unknown> | null;
};

function isConfirmedOutbound(event: PilotEvent, key: string) {
  const proof = event.metadata?.proof;
  if (event.metadata?.source !== "server_redirect" || !verifyOutboundProof(proof, key)) return false;
  const issuedAt = Date.parse(proof.timestamp);
  const storedAt = Date.parse(event.created_at);
  return proof.businessSlug === event.business_slug &&
    proof.driverSlug === (event.driver_slug ?? "") &&
    Number.isFinite(issuedAt) && Number.isFinite(storedAt) &&
    Math.abs(issuedAt - storedAt) < 5 * 60_000;
}

function getRollingProofWindowStart() {
  return new Date(Date.now() - 30 * 86400000).toISOString();
}

export default async function ReferralProofPage() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const proofKey = process.env.RLG_PROOF_SIGNING_KEY;
  const since = getRollingProofWindowStart();
  let events: PilotEvent[] = [];
  let error = "";
  if (!url || !key || !proofKey || proofKey.length < 32) error = "Storage or proof verification is not configured.";
  else {
    try {
      const query = new URLSearchParams({
        select: "id,business_slug,driver_slug,category,created_at,metadata",
        event_type: "eq.cta_click",
        created_at: "gte." + since,
        order: "created_at.desc",
        limit: "1000",
      });
      const response = await fetch(url.replace(/\/$/, "") + "/rest/v1/pilot_events?" + query, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Storage read failed (HTTP " + response.status + ")");
      const rows = await response.json() as PilotEvent[];
      const nonces = new Set<string>();
      events = rows.filter(event => {
        if (!isConfirmedOutbound(event, proofKey!)) return false;
        const proof = event.metadata?.proof as { nonce: string };
        if (nonces.has(proof.nonce)) return false;
        nonces.add(proof.nonce);
        return true;
      });
    } catch (e) {
      error = e instanceof Error ? e.message : "Report could not be loaded";
    }
  }
  const byBusiness = new Map<string, { clicks: number; drivers: Set<string> }>();
  for (const event of events) {
    const slug = event.business_slug || "Unknown";
    const summary = byBusiness.get(slug) ?? { clicks: 0, drivers: new Set<string>() };
    summary.clicks++;
    if (event.driver_slug) summary.drivers.add(event.driver_slug);
    byBusiness.set(slug, summary);
  }
  const rows = Array.from(byBusiness.entries()).sort((a, b) => b[1].clicks - a[1].clicks);

  return <main className="min-h-screen bg-slate-50 p-6 text-slate-950">
    <div className="mx-auto max-w-5xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-cyan-700">Private pilot evidence</p>
        <h1 className="mt-2 text-3xl font-black">Tracked outbound referrals</h1>
        <p className="mt-3 max-w-3xl text-sm text-slate-700">Last 30 days; maximum 1,000 recent matching records. These are HMAC-verified, persisted outbound link requests through Rider Local Guide, excluding duplicate proof nonces. Counts show outbound link requests, not confirmed site arrivals, unique customers, bookings, or revenue. Driver source is a link parameter and is not independently authenticated.</p>
      </header>
      {error ? <p className="rounded-xl border border-red-200 bg-red-50 p-4 font-semibold text-red-800">{error}</p> : null}
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-white p-5 shadow-sm"><p className="text-sm text-slate-600">Signed outbound requests</p><p className="text-3xl font-black">{events.length}</p></div>
        <div className="rounded-xl bg-white p-5 shadow-sm"><p className="text-sm text-slate-600">Businesses receiving clicks</p><p className="text-3xl font-black">{rows.length}</p></div>
        <div className="rounded-xl bg-white p-5 shadow-sm"><p className="text-sm text-slate-600">Clicks with driver source</p><p className="text-3xl font-black">{events.filter(e => e.driver_slug).length}</p></div>
      </section>
      <section className="overflow-x-auto rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-4 text-xl font-black">By business</h2>
        <table className="w-full min-w-[480px] text-sm"><thead><tr className="border-b text-left"><th className="py-2">Business slug</th><th>Signed requests</th><th>Driver sources (reported)</th></tr></thead><tbody>{rows.map(([slug, row]) => <tr key={slug} className="border-b border-slate-100"><td className="py-3">{slug}</td><td>{row.clicks}</td><td>{row.drivers.size}</td></tr>)}</tbody></table>
        {!rows.length && !error ? <p className="py-5 text-sm text-slate-500">No server-recorded outbound clicks in this period.</p> : null}
      </section>
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
        <strong>Merchant proof standard:</strong> share only aggregate counts from this private report, identify the date range, and label these as outbound intent. A business-confirmed booking or purchase requires the business to verify it separately. Do not share rider personal information.
      </section>
    </div>
  </main>;
}
