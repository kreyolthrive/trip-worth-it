"use client";

import { useState, type FormEvent } from "react";

type Decision = "review" | "reject";
type Result = { ok?: boolean; status?: string; error?: string };

export default function LocalReviewForm() {
  const [applicationId, setApplicationId] = useState("");
  const [businessId, setBusinessId] = useState("");
  const [decision, setDecision] = useState<Decision>("review");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/internal/api/business-reviews", {
        method: "POST", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: decision, applicationId: applicationId.trim(),
          businessId: decision === "review" ? businessId.trim() : null,
          reason: reason.trim(),
        }),
      });
      const result = await response.json() as Result;
      if (!response.ok) throw new Error(result.error || "Review action rejected");
      setMessage(result.status === "reviewed"
        ? "QA review recorded. Listing publication still requires separate approval evidence."
        : "QA rejection recorded. This application was not published.");
      setReason("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Review unavailable");
    } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-6">
    <label className="block text-sm font-semibold">Application ID (UUID)
      <input required autoComplete="off" spellCheck={false} maxLength={36}
        value={applicationId} onChange={e=>setApplicationId(e.target.value)}
        placeholder="Copy from isolated QA application record"
        className="mt-2 w-full rounded-lg border border-slate-300 p-3 font-mono text-sm" />
    </label>
    <label className="block text-sm font-semibold">Decision
      <select value={decision} onChange={e=>setDecision(e.target.value as Decision)}
        className="mt-2 w-full rounded-lg border border-slate-300 p-3">
        <option value="review">Reviewed — link to vetted QA directory record</option>
        <option value="reject">Reject — do not publish</option>
      </select>
    </label>
    {decision === "review" && <label className="block text-sm font-semibold">Vetted business ID (UUID)
      <input required maxLength={36} autoComplete="off" spellCheck={false}
        value={businessId} onChange={e=>setBusinessId(e.target.value)}
        placeholder="Existing, independently checked QA business record"
        className="mt-2 w-full rounded-lg border border-slate-300 p-3 font-mono text-sm" />
    </label>}
    <label className="block text-sm font-semibold">Evidence / reviewer reason
      <textarea required minLength={8} maxLength={500} rows={4}
        value={reason} onChange={e=>setReason(e.target.value)}
        placeholder="Explain the review decision and source evidence without entering personal contact details"
        className="mt-2 w-full rounded-lg border border-slate-300 p-3 text-sm" />
    </label>
    <button disabled={busy} type="submit"
      className="rounded-lg bg-slate-900 px-5 py-3 font-semibold text-white disabled:opacity-50">
      {busy ? "Recording QA decision…" : "Record QA decision"}
    </button>
    {message && <p role="status" className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">{message}</p>}
  </form>;
}
