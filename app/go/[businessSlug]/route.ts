import { NextRequest, NextResponse } from "next/server";
import { miamiPublicCatalog } from "@/lib/miamiCatalog";
import { issueOutboundProof } from "@/lib/rlgProof";
import { PLACEMENT_COOKIE, revalidatePlacementProof, recordPlacementEvent } from "@/lib/rlgPlacementServer";
import { placementEventKey } from "@/lib/rlgPlacement";
import { approvedFoundingCandidates, foundingCollectionEnabled, isFoundingCandidate } from "@/lib/rlgFoundingCollection";
import { getCurrentlyApprovedPilotSlugs } from "@/lib/rlgPublicationServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Only catalog destinations may be opened. An arbitrary "url" query argument
 * is never accepted: this route must not become an open redirect.
 *
 * An accepted first-party redirect is an observed outbound click, NOT proof
 * of merchant site arrival, phone call, booking or transaction.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ businessSlug: string }> }
) {
  const { businessSlug } = await params;
  const publicListing = miamiPublicCatalog.find((business) => business.slug === businessSlug);
  // Existing public listings stay available; never redirect to a newly
  // proposed founding candidate without a fresh server-side approval check.
  const candidate = !publicListing && isFoundingCandidate(businessSlug) &&
    foundingCollectionEnabled(process.env.RLG_ENVIRONMENT, process.env.VERCEL_ENV)
      ? approvedFoundingCandidates(await getCurrentlyApprovedPilotSlugs()).find((business) => business.slug === businessSlug)
      : undefined;
  const listing = publicListing ?? (candidate ? { ...candidate, pilotStatus: "participating" } : undefined);
  if (!listing) {
    return NextResponse.json({ error: "Unknown directory business." }, { status: 404 });
  }

  let destination: URL;
  try {
    destination = new URL(listing.href);
    if (destination.protocol !== "https:" || !destination.hostname) throw new Error("Unsafe destination");
  } catch {
    return NextResponse.json({ error: "Destination unavailable." }, { status: 503 });
  }

  // Verified vehicle attribution never comes from the browser's `driver` parameter.
  // The signed, expiring HttpOnly proof must match the *current* assignment.
  if (process.env.RLG_ENVIRONMENT === "preview" && process.env.VERCEL_ENV !== "production") {
    try {
      const cookieProof = request.cookies.get(PLACEMENT_COOKIE)?.value;
      const verified = cookieProof ? await revalidatePlacementProof(cookieProof) : null;
      if (verified) {
        try {
          await recordPlacementEvent(verified, "business_action_click", listing.slug, placementEventKey(cookieProof!, "business_action_click", listing.slug));
        } catch {
          console.error("[rlg:placement] authoritative click not persisted");
        }
      }
    } catch {
      // A database error never upgrades legacy self-reported attribution.
      console.error("[rlg:placement] attribution validation unavailable");
    }
  }

  const driver = request.nextUrl.searchParams.get("driver") ?? "";
  const previewPlacementPilot = process.env.RLG_ENVIRONMENT === "preview" && process.env.VERCEL_ENV !== "production";
  // Retain legacy public click telemetry, but suppress client-claimed driver identity
  // and legacy referral proofs in the placement preview. These are not rewards evidence.
  const driverSlug = !previewPlacementPilot && /^[a-z0-9][a-z0-9-]{0,79}$/i.test(driver) ? driver : "";
  const supabaseUrl = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const proofKey = process.env.RLG_PROOF_SIGNING_KEY;
  const proof = !previewPlacementPilot && proofKey && proofKey.length >= 32 ? issueOutboundProof(listing.slug, driverSlug, destination.origin, proofKey) : null;

  if (!previewPlacementPilot && supabaseUrl && key) {
    try {
      const response = await fetch(supabaseUrl.replace(/\/$/, "") + "/rest/v1/pilot_events", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": key,
          "Authorization": `Bearer ${key}`,
          "Prefer": "return=minimal",
        },
        body: JSON.stringify({
          event_type: "cta_click",
          business_slug: listing.slug,
          driver_slug: driverSlug,
          category: listing.category,
          neighborhood: "Miami",
          page_path: "/miami",
          metadata: {
            source: "server_redirect",
            environment: process.env.VERCEL_ENV === "production" ? "production" : "preview",
            destination_origin: destination.origin,
            pilot_status: listing.pilotStatus,
            // This is self-reported QR/link context, not a verified driver identity.
            driver_source_verified: false,
            // Only events with a valid server MAC are eligible for merchant reports.
            proof,
          },
        }),
        signal: AbortSignal.timeout(3500),
        cache: "no-store",
      });
      if (!response.ok) console.error("[rlg:outbound-tracking] storage rejected", response.status);
    } catch (error) {
      console.error("[rlg:outbound-tracking] storage unavailable", error);
    }
  } else {
    console.error("[rlg:outbound-tracking] telemetry unavailable: missing server config");
  }

  // Do not falsely promise tracking success; navigation remains available.
  const result = NextResponse.redirect(destination.toString(), 307);
  result.headers.set("Cache-Control", "no-store, private");
  result.headers.set("Referrer-Policy", "no-referrer");
  return result;
}
