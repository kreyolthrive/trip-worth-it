import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function fail(status: number, message: string) {
  return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Read-only integration gate for a real Supabase Auth operator session.
 * Disabled unless explicitly enabled in a distinct, hosted preview project.
 * Existing Basic proxy still applies; this route does not mint a session,
 * approve a business, publish evidence, or grant any write permission.
 */
export async function GET(request: NextRequest) {
  const ref = process.env.RLG_PREVIEW_SUPABASE_REF;
  const production = process.env.RLG_PRODUCTION_SUPABASE_REF;
  const base = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const publishable = process.env.RLG_PREVIEW_PUBLISHABLE_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const enabled = process.env.RLG_OPERATOR_SESSION_PROBE === "ISOLATED_PREVIEW_READ_ONLY" &&
    process.env.VERCEL_ENV === "preview" && process.env.RLG_ENVIRONMENT === "preview" &&
    !!ref && /^[a-z0-9]{20}$/.test(ref) && !!production &&
    /^[a-z0-9]{20}$/.test(production) && ref !== production &&
    base === "https://" + ref + ".supabase.co" &&
    !!publishable && !!serviceKey && serviceKey.length >= 32 &&
    !process.env.RLG_LOCAL_POSTGREST_QA;
  if (!enabled) return fail(503, "Operator session verification is unavailable");
  const bearer = request.headers.get("x-rlg-operator-access-token");
  if (!bearer || bearer.length < 30 || bearer.length > 4096 ||
      !/^[A-Za-z0-9_.-]+$/.test(bearer)) return fail(401, "Verified operator session required");

  // Never trust caller-provided user IDs, roles, or JWT claims. Ask the Auth
  // service to resolve the subject through its authenticated user endpoint.
  let operatorId: string;
  try {
    const response = await fetch(base + "/auth/v1/user", {
      headers: { apikey: publishable!, Authorization: "Bearer " + bearer },
      cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return fail(401, "Verified operator session required");
    const user: unknown = await response.json();
    if (!user || typeof user !== "object" || Array.isArray(user)) return fail(401, "Verified operator session required");
    const id = (user as { id?: unknown }).id;
    if (typeof id !== "string" || !UUID.test(id)) return fail(401, "Verified operator session required");
    operatorId = id;
  } catch { return fail(503, "Authentication provider unavailable"); }

  // Membership is protected server-side, not taken from user_metadata.
  // Re-read for each probe; absence, revocation or malformed response denies.
  try {
    const response = await fetch(base + "/rest/v1/rlg_operator_memberships?select=operator_id,role,active&operator_id=eq." + operatorId + "&limit=1", {
      headers: { apikey: serviceKey!, Authorization: "Bearer " + serviceKey! },
      cache: "no-store", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return fail(503, "Operator membership unavailable");
    const rows: unknown = await response.json();
    if (!Array.isArray(rows) || rows.length !== 1 ||
        rows[0]?.operator_id !== operatorId || rows[0]?.active !== true ||
        !["auditor", "reviewer", "approver"].includes(rows[0]?.role)) return fail(403, "Operator membership required");
    return NextResponse.json({ operatorId, role: rows[0].role, access: "read-only-identity-probe" }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch { return fail(503, "Operator membership unavailable"); }
}
