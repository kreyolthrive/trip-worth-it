import { NextRequest, NextResponse } from "next/server";
import { verifyLocalQaOperatorAssertion } from "@/lib/rlgLocalOperatorAssertion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function respond(status: number, message: string) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Local disposable QA operator-only decision endpoint, not a production
 * approval workflow. /internal proxy authenticates the temporary operator.
 * This route may only update an existing intake record, never publication
 * evidence or a public listing.
 */
export async function POST(request: NextRequest) {
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const isLocal = process.env.RLG_ENVIRONMENT === "preview" &&
    !process.env.VERCEL && !process.env.VERCEL_ENV &&
    process.env.RLG_LOCAL_POSTGREST_QA === "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA" &&
    !!base && /^http:\/\/127\.0\.0\.1:[0-9]{2,5}$/.test(base) &&
    !!key && key.length >= 32 && process.env.RLG_LOCAL_POSTGREST_KEY === key;
  if (!isLocal) return respond(503, "QA decisions unavailable outside disposable loopback");
  // Next.js may normalize request.url while retaining the actual loopback
  // Host header. Accept only an exact local Host + Origin pair; never trust
  // forwarded host headers or a caller-supplied arbitrary domain.
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  if (!host || !/^127\.0\.0\.1:[0-9]{2,5}$/.test(host) ||
      origin !== "http://" + host ||
      request.headers.get("sec-fetch-site") === "cross-site") {
    return respond(403, "Same-origin operator action required");
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return respond(415, "JSON required");
  }
  let body: Record<string, unknown>;
  try {
    const declared = Number(request.headers.get("content-length") ?? "0");
    if (declared > 2048) return respond(413, "Request too large");
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > 2048) return respond(413, "Request too large");
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw Error("bad body");
    body = parsed as Record<string, unknown>;
  } catch { return respond(400, "Invalid decision request"); }

  const applicationId = body.applicationId;
  const businessId = body.businessId;
  const action = body.action;
  const reason = body.reason;
  const actor = verifyLocalQaOperatorAssertion(
    request.headers.get("x-rlg-qa-operator-assertion"),
    process.env.RLG_LOCAL_OPERATOR_ASSERTION_KEY
  );
  if (!actor) return respond(403, "Verified QA operator assertion required");
  if (typeof applicationId !== "string" || !UUID.test(applicationId) ||
      !["review", "reject"].includes(String(action)) ||
      typeof reason !== "string" || reason.trim().length < 8 ||
      reason.trim().length > 500 ||
      (action === "review" && (typeof businessId !== "string" || !UUID.test(businessId))) ||
      (action === "reject" && businessId !== null)) {
    return respond(400, "Invalid reviewer decision parameters");
  }
  // Recheck a protected, server-only membership record on every operation.
  // A signed assertion proves test identity, NOT authorization; a revoked or
  // wrong-role identity is denied. The DB trigger enforces this again in the
  // atomic update to reject a membership revoked between check and write.
  const authHeaders = { apikey: key!, Authorization: "Bearer " + key! };
  try {
    const membership = await fetch(base! + "/rlg_operator_memberships?select=operator_id,role,active&operator_id=eq." + actor + "&limit=1", {
      headers: authHeaders, cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (!membership.ok) return respond(503, "QA membership unavailable");
    const members: unknown = await membership.json();
    if (!Array.isArray(members) || members.length !== 1 ||
        members[0]?.operator_id !== actor || members[0]?.role !== "reviewer" ||
        members[0]?.active !== true) return respond(403, "Reviewer membership required");
  } catch { return respond(503, "QA membership unavailable"); }
  const url = base! + "/business_intake_leads?id=eq." + encodeURIComponent(applicationId) + "&status=eq.new";
  const record = {
    status: action === "review" ? "reviewed" : "rejected",
    reviewed_business_id: action === "review" ? businessId : null,
    reviewed_by: actor,
    reviewer_id: actor,
    review_reason: reason.trim(),
  };
  try {
    const response = await fetch(url, {
      method: "PATCH",
      headers: {
        apikey: key!, Authorization: "Bearer " + key!,
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(record),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return respond(409, "QA review rejected or unavailable");
    const rows: unknown = await response.json();
    if (!Array.isArray(rows) || rows.length !== 1) {
      return respond(409, "Review already processed or not found");
    }
    return NextResponse.json({ ok: true, status: record.status }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch { return respond(503, "QA review storage unavailable"); }
}
