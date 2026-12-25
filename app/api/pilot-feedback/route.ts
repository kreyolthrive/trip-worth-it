import { NextRequest } from "next/server";
import { feedbackConfig } from "@/lib/rlgFeedbackAuthority";
import { submitQaFeedback } from "@/lib/rlgFeedbackRequest";
import { mintPlacementCookie, PLACEMENT_COOKIE, revalidatePlacementProof } from "@/lib/rlgPlacementServer";
import { getCurrentlyApprovedPilotSlugs } from "@/lib/rlgPublicationServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
  return submitQaFeedback(request, {
    env: process.env,
    passengerProof: request.cookies.get(PLACEMENT_COOKIE)?.value,
    verifyPassenger: revalidatePlacementProof,
    // A private, separately signed driver invitation was already verified. Reuse
    // placement revalidation on the server, never hand a driver a passenger proof.
    verifyDriver: async placement => revalidatePlacementProof(mintPlacementCookie({placementId:placement.placementId,assignmentId:placement.assignmentId,driverId:placement.driverId,campaignCode:placement.campaignCode})),
    approvedBusinesses: getCurrentlyApprovedPilotSlugs,
    persist: async record => {
      const config = feedbackConfig(process.env);
      if (!config) throw Error("QA feedback unavailable");
      const response = await fetch(config.url + "/rlg_pilot_feedback?on_conflict=idempotency_key&select=idempotency_key", {
        method:"POST", headers:{apikey:config.key,Authorization:"Bearer "+config.key,"Content-Type":"application/json",Prefer:"return=representation,resolution=ignore-duplicates"},
        body:JSON.stringify(record),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(3500),
      });
      if (!response.ok) throw Error("Feedback unavailable");
      const rows: unknown = await response.json();
      if (!Array.isArray(rows) || rows.length > 1 || (rows.length === 1 && rows[0]?.idempotency_key !== record.idempotency_key)) throw Error("Unexpected feedback response");
      return rows.length === 1 ? "recorded" : "duplicate";
    },
  });
}
