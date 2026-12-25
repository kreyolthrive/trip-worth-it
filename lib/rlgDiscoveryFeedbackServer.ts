import "server-only";
import { createHmac } from "node:crypto";
import type { DiscoveryFeedback } from "./rlgDiscoveryFeedback";

/** Deliberately local-only until isolated data replay and pilot release authorization. */
export function discoveryFeedbackConfig() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const origin = process.env.RLG_LOCAL_APP_ORIGIN;
  const runId = process.env.RLG_PLACEMENT_QA_RUN_ID;
  const signingKey = process.env.RLG_PLACEMENT_SIGNING_KEY;
  if (process.env.RLG_ENVIRONMENT !== "preview" || process.env.VERCEL || process.env.VERCEL_ENV ||
      process.env.RLG_LOCAL_POSTGREST_QA !== "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA" ||
      !url || !/^http:\/\/127\.0\.0\.1:[0-9]{2,5}$/.test(url) ||
      !origin || !/^http:\/\/127\.0\.0\.1:[0-9]{2,5}$/.test(origin) ||
      !key || key.length < 32 || key !== process.env.RLG_LOCAL_POSTGREST_KEY ||
      !signingKey || signingKey.length < 32 ||
      !runId || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(runId)) return null;
  return {url, key, runId, signingKey, origin};
}
type Config = NonNullable<ReturnType<typeof discoveryFeedbackConfig>>;
type FeedbackSummary = { responses: number; novelty_answered: number; new_business: number; known_learned: number; not_this_time: number; intent_answered: number; intent_yes: number; intent_maybe: number; intent_no: number };

export async function saveDiscoveryFeedback(config: Config, proof: string, feedback: DiscoveryFeedback) {
  // Domain-separated receipt, not an identity or financial artifact. Stable for
  // this QA cookie and business; refreshed QR sessions can produce another response.
  const receipt = createHmac("sha256",config.signingKey)
    .update(JSON.stringify(["discovery-feedback-v1",config.runId,proof,feedback.businessSlug])).digest("hex");
  const response = await fetch(config.url + "/rlg_discovery_feedback_qa?on_conflict=receipt", {
    method: "POST",
    headers: {apikey:config.key, Authorization:"Bearer "+config.key, "Content-Type":"application/json", Prefer:"resolution=ignore-duplicates,return=representation"},
    body: JSON.stringify({receipt,test_run_id:config.runId,business_slug:feedback.businessSlug,novelty:feedback.novelty,intent:feedback.intent}),
    cache:"no-store",signal:AbortSignal.timeout(3500),
  });
  if (!response.ok) throw new Error("Feedback storage unavailable");
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || rows.length > 1 || (rows.length === 1 && rows[0]?.receipt !== receipt)) throw new Error("Feedback storage returned unexpected response");
  return rows.length === 1 ? "recorded" : "already_recorded";
}

export async function readDiscoveryFeedbackSummary(config: Config): Promise<FeedbackSummary> {
  const fields = ["responses","novelty_answered","new_business","known_learned","not_this_time","intent_answered","intent_yes","intent_maybe","intent_no"] as const;
  const response = await fetch(config.url + "/rlg_discovery_feedback_summary_qa?select=" + fields.join(",") + "&test_run_id=eq." + config.runId, {
    headers:{apikey:config.key,Authorization:"Bearer "+config.key},cache:"no-store",signal:AbortSignal.timeout(3500),
  });
  if (!response.ok) throw new Error("Feedback summary unavailable");
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || rows.length > 1) throw new Error("Feedback summary unavailable");
  if (rows.length === 0) return {responses:0,novelty_answered:0,new_business:0,known_learned:0,not_this_time:0,intent_answered:0,intent_yes:0,intent_maybe:0,intent_no:0};
  if (!rows[0] || typeof rows[0] !== "object") throw new Error("Feedback summary unavailable");
  const row = rows[0] as Record<string,unknown>;
  if (fields.some(field => typeof row[field] !== "number" || !Number.isSafeInteger(row[field]) || Number(row[field]) < 0)) throw new Error("Invalid feedback summary");
  const x = row as FeedbackSummary;
  if (x.novelty_answered !== x.new_business+x.known_learned+x.not_this_time ||
      x.intent_answered !== x.intent_yes+x.intent_maybe+x.intent_no ||
      x.novelty_answered > x.responses || x.intent_answered > x.responses) throw new Error("Invalid feedback totals");
  return x;
}
