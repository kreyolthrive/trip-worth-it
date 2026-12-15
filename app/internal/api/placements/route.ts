import { NextRequest, NextResponse } from "next/server";
import { createPlacementToken } from "@/lib/rlgPlacement";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Action = "issue" | "revoke" | "replace";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const clean = (v: unknown, max: number) => typeof v === "string" && v.trim().length <= max ? v.trim() : "";
function denied(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

/** Protected by the /internal proxy; no browser request can access the service-role key. */
export async function POST(req: NextRequest) {
  if (process.env.RLG_ENVIRONMENT !== "preview" || process.env.VERCEL_ENV === "production")
    return denied(503, "QA placement administration is disabled");
  const ref = process.env.RLG_PREVIEW_SUPABASE_REF;
  const prod = process.env.RLG_PRODUCTION_SUPABASE_REF;
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!ref || !prod || ref === prod || ref === "rodtivwdexjxkdgjgpbl" || !/^[a-z0-9]{20}$/.test(ref) ||
      !/^[a-z0-9]{20}$/.test(prod) || !url || !service ||
      new URL(url).hostname !== ref + ".supabase.co")
    return denied(503, "Isolated preview database is required");
  if (req.headers.get("origin") !== req.nextUrl.origin ||
      req.headers.get("sec-fetch-site") === "cross-site")
    return denied(403, "Same-origin request required");
  if (!req.headers.get("content-type")?.includes("application/json"))
    return denied(415, "JSON required");
  const length = Number(req.headers.get("content-length") || 0);
  if (length > 4096) return denied(413, "Request too large");
  let body: Record<string, unknown>;
  try {
    body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body) ||
        JSON.stringify(body).length > 4096) throw Error();
  } catch { return denied(400, "Invalid request"); }
  const action = body.action as Action;
  const requestKey = clean(body.requestKey, 36);
  const placementId = clean(body.placementId, 36);
  const driverId = clean(body.driverId, 36);
  const actor = (process.env.RLG_INTERNAL_USERNAME || "").trim();
  const approvalReference = clean(body.approvalReference, 160);
  const campaignCode = clean(body.campaignCode, 80);
  const vehicleReference = clean(body.vehicleReference, 100);
  if (!["issue", "revoke", "replace"].includes(action) ||
      !uuid.test(requestKey) || actor.length < 3 || actor.length > 100 || approvalReference.length < 3 ||
      (action !== "issue" && !uuid.test(placementId)) ||
      (action !== "revoke" && (!uuid.test(driverId) || vehicleReference.length < 3)) ||
      (action === "issue" && !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(campaignCode)))
    return denied(400, "Invalid placement review parameters");
  // The raw 256-bit secret is never sent to Supabase or stored in the audit table.
  const issued = action === "issue" ? createPlacementToken() : null;
  try {
    const response = await fetch(url + "/rest/v1/rpc/rlg_admin_qa_placement", {
      method: "POST",
      headers: {
        apikey: service,
        Authorization: "Bearer " + service,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_request_key: requestKey,
        p_action: action,
        p_placement_id: action === "issue" ? null : placementId,
        p_driver_id: action === "revoke" ? null : driverId,
        p_token_hash: issued?.tokenHash || null,
        p_campaign_code: action === "issue" ? campaignCode : null,
        p_vehicle_reference: action === "revoke" ? null : vehicleReference,
        p_actor: actor, p_approval_reference: approvalReference,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return denied(409, "Placement operation not authorized or unavailable");
    const result = await response.json() as Record<string, unknown>;
    return NextResponse.json({
      ok: true, action, ...result,
      ...(issued ? { qaUrl: new URL("/p/" + issued.token, req.nextUrl.origin).toString() } : {}),
    }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  } catch { return denied(503, "Placement service unavailable"); }
}

/** Read-only operator inventory. Never returns token hashes, driver contact data or secrets. */
export async function GET(req: NextRequest) {
  if (process.env.RLG_ENVIRONMENT !== "preview" || process.env.VERCEL_ENV === "production")
    return denied(503, "Preview placement inventory is disabled");
  const previewRef = process.env.RLG_PREVIEW_SUPABASE_REF;
  const productionRef = process.env.RLG_PRODUCTION_SUPABASE_REF;
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!previewRef || !productionRef || previewRef === productionRef || previewRef === "rodtivwdexjxkdgjgpbl" ||
      !/^[a-z0-9]{20}$/.test(previewRef) || !/^[a-z0-9]{20}$/.test(productionRef) ||
      !url || !service || new URL(url).hostname !== previewRef + ".supabase.co")
    return denied(503, "Isolated preview database is required");
  const get = async (table: string, query: string) => {
    const response = await fetch(url + "/rest/v1/" + table + "?" + query, {
      headers: {apikey: service, Authorization: "Bearer " + service},
      cache: "no-store", signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw new Error("Inventory query failed");
    return response.json();
  };
  try {
    const [placements, assignments, drivers] = await Promise.all([
      get("rlg_vehicle_placements", "select=id,placement_code,campaign_code,status,created_at,updated_at&order=created_at.desc&limit=100"),
      get("rlg_vehicle_assignments", "select=id,placement_id,driver_id,status,valid_from,valid_until&order=valid_from.desc&limit=200"),
      get("drivers", "select=id,driver_slug,city,status&status=eq.active&order=driver_slug.asc&limit=200"),
    ]);
    return NextResponse.json({placements, assignments, drivers, qaOnly:true}, {
      headers: {"Cache-Control": "no-store", "X-Robots-Tag": "noindex"},
    });
  } catch {
    return denied(503, "Preview inventory is unavailable");
  }
}
