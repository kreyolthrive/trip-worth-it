import { createHash, createHmac, timingSafeEqual } from "node:crypto";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type FeedbackPlacement = { placementId: string; assignmentId: string; driverId: string; campaignCode: string };
export type DriverInvitation = FeedbackPlacement & { audience: "rlg-driver-weekly-qa"; week: string; expiresAt: number };
export function utcWeek(now: number) {
  const d = new Date(now); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10);
}
export function feedbackConfig(env: NodeJS.ProcessEnv) {
  const url = env.SUPABASE_URL?.trim();
  const key = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  // Trust only the disposable server's explicit external browser origin.
  // Next may construct request.url using localhost even on a 127.0.0.1 listener.
  const origin = env.RLG_LOCAL_APP_ORIGIN;
  if (!origin || !/^http:\/\/127\.0\.0\.1:[1-9][0-9]{3,4}$/.test(origin)) return null;
  const port = Number(origin.slice(origin.lastIndexOf(":") + 1));
  if (port < 1024 || port > 65535) return null;
  const runId = env.RLG_PLACEMENT_QA_RUN_ID;
  const driverKey = env.RLG_FEEDBACK_DRIVER_QA_KEY;
  const placementKey = env.RLG_PLACEMENT_SIGNING_KEY;
  if (env.RLG_FEEDBACK_QA !== "DISPOSABLE_LOCAL_ONLY" || env.RLG_ENVIRONMENT !== "preview" || env.VERCEL || env.VERCEL_ENV || env.RLG_LOCAL_POSTGREST_QA !== "I_ACKNOWLEDGE_DISPOSABLE_LOCAL_QA" || !url || !/^http:\/\/127\.0\.0\.1:[0-9]{2,5}$/.test(url) || !key || key.length < 32 || key !== env.RLG_LOCAL_POSTGREST_KEY || !runId || !UUID.test(runId) || !placementKey || placementKey.length < 32 || !driverKey || driverKey.length < 48 || driverKey === key || driverKey === placementKey) return null;
  return { url, key, runId, driverKey, origin };
}
export function issueDriverInvitation(value: DriverInvitation, secret: string) {
  if (secret.length < 48) throw Error("Separate invitation key is required");
  const payload = Buffer.from(JSON.stringify(value)).toString("base64url");
  return payload + "." + createHmac("sha256", secret).update(payload).digest("base64url");
}
export function verifyDriverInvitation(token: string, secret: string, now = Date.now()): DriverInvitation | null {
  if (secret.length < 48 || token.length > 2048) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined || !/^[A-Za-z0-9_-]+$/.test(payload) || !/^[A-Za-z0-9_-]{43}$/.test(signature)) return null;
  const expected = createHmac("sha256", secret).update(payload).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const v = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as DriverInvitation;
    if (!v || v.audience !== "rlg-driver-weekly-qa" || ![v.placementId,v.assignmentId,v.driverId].every(id => typeof id === "string" && UUID.test(id)) || typeof v.campaignCode !== "string" || v.campaignCode.length < 1 || v.campaignCode.length > 100 || v.week !== utcWeek(now) || !Number.isSafeInteger(v.expiresAt) || v.expiresAt <= now || v.expiresAt > now + 7*86400000) return null;
    return v;
  } catch { return null; }
}
export function feedbackIdempotency(kind: "passenger" | "driver", runId: string, identity: string, scope: string) {
  return createHash("sha256").update(JSON.stringify(["rlg-feedback-v1", kind, runId, identity, scope])).digest("hex");
}
