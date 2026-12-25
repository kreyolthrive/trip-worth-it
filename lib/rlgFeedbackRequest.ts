import { feedbackConfig, feedbackIdempotency, verifyDriverInvitation, utcWeek, type FeedbackPlacement } from "./rlgFeedbackAuthority";
import { validateFeedback } from "./rlgPilotFeedback";
export type FeedbackRecord = { kind: "passenger" | "driver"; business_slug: string | null; answers: Record<string,string>; placement_id: string; assignment_id: string; driver_id: string; campaign_code: string; response_week: string; is_qa: true; test_run_id: string; idempotency_key: string };
type Dependencies = {
  env: NodeJS.ProcessEnv;
  passengerProof: string | undefined;
  verifyPassenger: (proof: string) => Promise<FeedbackPlacement | null>;
  verifyDriver: (placement: FeedbackPlacement) => Promise<FeedbackPlacement | null>;
  approvedBusinesses: () => Promise<ReadonlySet<string>>;
  persist: (record: FeedbackRecord) => Promise<"recorded" | "duplicate">;
  now?: number;
};
const result = (status: number, message: string, recorded = false) => Response.json({ recorded, message }, {status,headers:{"Cache-Control":"no-store"}});
async function boundedJson(request: Request): Promise<unknown> {
  if (!request.body || !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw Error("Invalid request");
  const reader = request.body.getReader();
  let length = 0, body = "";
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const {done,value} = await reader.read(); if (done) break;
      length += value.byteLength; if (length > 4096) { await reader.cancel(); throw Error("Request too large"); }
      body += decoder.decode(value,{stream:true});
    }
    return JSON.parse(body+decoder.decode());
  } finally { reader.releaseLock(); }
}
/** Separate, anonymous-to-merchant survey path. Never writes tracking/finance tables. */
export async function submitQaFeedback(request: Request, deps: Dependencies): Promise<Response> {
  const config = feedbackConfig(deps.env);
  if (!config) return result(404,"Feedback testing is unavailable.");
  if (request.headers.get("origin") !== config.origin) return result(403,"Request not authorized.");
  let body: unknown; try { body = await boundedJson(request); } catch { return result(400,"Choose valid answers."); }
  const input = validateFeedback(body); if (!input) return result(400,"Choose valid answers for every question.");
  const now = deps.now ?? Date.now();
  try {
    let authority: FeedbackPlacement | null; let identity: string; let scope: string;
    if (input.kind === "driver") {
      const header = request.headers.get("authorization") ?? "";
      const invitation = header.startsWith("Bearer ") ? verifyDriverInvitation(header.slice(7),config.driverKey,now) : null;
      if (!invitation) return result(401,"A current private driver invitation is required.");
      authority = await deps.verifyDriver(invitation);
      if (!authority || authority.driverId !== invitation.driverId || authority.placementId !== invitation.placementId || authority.assignmentId !== invitation.assignmentId || authority.campaignCode !== invitation.campaignCode) return result(403,"Driver assignment no longer eligible.");
      identity = authority.driverId; scope = utcWeek(now);
    } else {
      if (!deps.passengerProof) return result(401,"Open the guide using an approved QA vehicle QR first.");
      authority = await deps.verifyPassenger(deps.passengerProof);
      if (!authority) return result(403,"QR assignment no longer eligible.");
      if (input.businessSlug && !(await deps.approvedBusinesses()).has(input.businessSlug)) return result(403,"This business is not currently approved for feedback.");
      identity = deps.passengerProof; scope = input.businessSlug ?? "guide";
    }
    const record: FeedbackRecord = { kind: input.kind, business_slug:input.businessSlug, answers:input.answers, placement_id:authority.placementId, assignment_id:authority.assignmentId, driver_id:authority.driverId, campaign_code:authority.campaignCode,response_week:utcWeek(now),is_qa:true,test_run_id:config.runId,idempotency_key:feedbackIdempotency(input.kind,config.runId,identity,scope) };
    const outcome = await deps.persist(record);
    return outcome === "recorded" ? result(201,"Thank you. Your QA feedback was saved.",true) : result(409,"Feedback has already been recorded for this context.");
  } catch { return result(503,"Feedback could not be saved. Please try again later."); }
}
