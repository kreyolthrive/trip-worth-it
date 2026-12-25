import { NextRequest, NextResponse } from "next/server";
import { placementScanWindowKey } from "@/lib/rlgPlacement";
import { mintPlacementCookie, PLACEMENT_COOKIE, recordPlacementEvent, resolvePlacementToken } from "@/lib/rlgPlacementServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** An opaque vehicle QR token resolves to a current, approved assignment on the server. */
export async function GET(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const unavailable = () => new NextResponse("This vehicle QR placement is unavailable.", {
    status: 404,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" },
  });

  // Until the dedicated placement schema is verified in an isolated preview,
  // do not expose this unfinished route in production.
  if (process.env.RLG_ENVIRONMENT !== "preview" || process.env.VERCEL_ENV === "production") return unavailable();
  try {
    const placement = await resolvePlacementToken(token);
    if (!placement) return unavailable();
    const proof = mintPlacementCookie(placement);
    try {
      await recordPlacementEvent(placement, "raw_scan", undefined, placementScanWindowKey(token, placement.assignmentId));
    } catch {
      // A scan is not a verified purchase; navigation is still free.
      console.error("[rlg:placement] scan telemetry was not persisted");
    }
    // In the isolated passenger pilot, scanning starts with mood-led discovery.\n    // Do not expose driver identifiers or opaque tokens in the redirect URL.\n    const destination = new URL("/discover", request.url);
    const response = NextResponse.redirect(destination, 303);
    response.cookies.set(PLACEMENT_COOKIE, proof, {
      httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 900,
    });
    response.headers.set("Cache-Control", "no-store, private");
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex");
    return response;
  } catch (error) {
    // Never substitute a user-supplied driver slug for an unavailable placement lookup.
    // Only an explicitly configured, loopback-only disposable QA run gets
    // sanitized diagnostics. Never log raw QR token or environment secrets.
    if (process.env.RLG_LOCAL_POSTGREST_QA === "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA" &&
        !process.env.VERCEL && !process.env.VERCEL_ENV &&
        process.env.SUPABASE_URL?.startsWith("http://127.0.0.1:")) {
      const reason = error instanceof Error
        ? error.message.replace(/[^a-zA-Z0-9 _.,:()/-]/g, "?").slice(0,120)
        : "unknown";
      console.error("[rlg:placement:local-qa] QR entry failed:", reason);
    }
    return unavailable();
  }
}
