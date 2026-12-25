import { NextRequest, NextResponse } from "next/server";
import { parseDiscoveryFeedback } from "@/lib/rlgDiscoveryFeedback";
import { discoveryFeedbackConfig, saveDiscoveryFeedback } from "@/lib/rlgDiscoveryFeedbackServer";
import { PLACEMENT_COOKIE, revalidatePlacementProof } from "@/lib/rlgPlacementServer";
import { getCuratedCatalog } from "@/lib/curatedCatalog";
import { approvedFoundingCandidates } from "@/lib/rlgFoundingCollection";
import { getCurrentlyApprovedPilotSlugs } from "@/lib/rlgPublicationServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reply = (body: object, status: number) => NextResponse.json(body,{status,headers:{"Cache-Control":"no-store, private"}});

export async function POST(request: NextRequest) {
  const config = discoveryFeedbackConfig();
  if (!config) return reply({error:"Feedback is unavailable."},404);
  // No cross-site form or arbitrary client identity can submit feedback.
  if (request.headers.get("origin") !== request.nextUrl.origin ||
      !/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) return reply({error:"Invalid feedback request."},403);
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > 1024) return reply({error:"Feedback too large."},413);
    body = JSON.parse(text);
  } catch { return reply({error:"Invalid feedback."},400); }
  const feedback = parseDiscoveryFeedback(body);
  if (!feedback) return reply({error:"Choose at least one response."},400);
  const proof = request.cookies.get(PLACEMENT_COOKIE)?.value;
  try {
    if (!proof || !(await revalidatePlacementProof(proof))) return reply({error:"A current QA QR session is required."},403);
    const curated = getCuratedCatalog().some(place => place.slug === feedback.businessSlug && place.directoryRole !== "landmark" && place.serviceReach !== "statewide");
    if (!curated && !approvedFoundingCandidates(await getCurrentlyApprovedPilotSlugs()).some(place => place.slug === feedback.businessSlug)) return reply({error:"Business unavailable."},404);
    const result = await saveDiscoveryFeedback(config,proof,feedback);
    return reply({ok:true,result},result === "recorded" ? 201 : 200);
  } catch {
    return reply({error:"Feedback was not confirmed. Please retry."},503);
  }
}
