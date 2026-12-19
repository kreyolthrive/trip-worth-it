import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const PLACEMENT_EVENTS = ["raw_scan", "qualified_visit", "listing_view", "business_action_click"] as const;
export type PlacementEventType = (typeof PLACEMENT_EVENTS)[number];

/** Deduplicates a signed visit's scan and each business outbound action. */
export function placementEventKey(
  signedProof: string,
  eventType: "raw_scan" | "business_action_click",
  businessSlug?: string
): string {
  if (!signedProof || signedProof.length > 2048 ||
      (eventType === "business_action_click" && !businessSlug)) {
    throw new Error("Invalid placement event context");
  }
  return "placement:" + eventType + ":" +
    createHash("sha256").update(signedProof + "\n" + eventType + "\n" +
      (businessSlug || "")).digest("hex");
}

/** QA scan counter: repeated requests to the same assigned QR within one five-minute
 * window produce one event. This is abuse suppression, not unique-passenger counting. */
export function placementScanWindowKey(token: string, assignmentId: string, now = Date.now()): string {
  const tokenHash = hashPlacementToken(token);
  if (!/^[0-9a-f-]{36}$/i.test(assignmentId) || !Number.isSafeInteger(now) || now < 0)
    throw new Error("Invalid placement scan context");
  const bucket = Math.floor(now / 300000);
  return "placement:raw_scan:" +
    createHash("sha256").update(tokenHash + ":" + assignmentId + ":" + bucket).digest("hex");
}

export type PlacementState = "active" | "suspended" | "revoked";
export type AssignmentState = "active" | "ended" | "suspended" | "revoked";

export function createPlacementToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: createHash("sha256").update(token, "utf8").digest("hex") };
}

export function hashPlacementToken(token: string): string {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new Error("Invalid placement token");
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function issuePlacementProof(input: {
  placementId: string;
  assignmentId: string;
  driverId: string;
  campaignCode: string;
  expiresAt: number;
}, secret: string): string {
  if (secret.length < 32) throw new Error("Placement signing key must be at least 32 characters");
  const payload = Buffer.from(JSON.stringify(input)).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return payload + "." + signature;
}

export function verifyPlacementProof(proof: string, secret: string, now = Date.now()): {
  placementId: string; assignmentId: string; driverId: string; campaignCode: string; expiresAt: number;
} | null {
  if (secret.length < 32) return null;
  const [payload, signature, extra] = proof.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = createHmac("sha256", secret).update(payload).digest();
  let actual: Buffer;
  try { actual = Buffer.from(signature, "base64url"); } catch { return null; }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      placementId: string; assignmentId: string; driverId: string; campaignCode: string; expiresAt: number;
    };
    if (!value.placementId || !value.assignmentId || !value.driverId || !value.campaignCode ||
      !Number.isSafeInteger(value.expiresAt) || value.expiresAt <= now) return null;
    return value;
  } catch { return null; }
}

export function isPlacementUsable(
  placement: { status: PlacementState },
  assignment: { status: AssignmentState; valid_from: string; valid_until: string | null },
  now = Date.now()
): boolean {
  const instant = now;
  return placement.status === "active" &&
    assignment.status === "active" &&
    Date.parse(assignment.valid_from) <= instant &&
    (assignment.valid_until === null || Date.parse(assignment.valid_until) > instant);
}

export function safeBusinessDestination(value: string, allowedHosts: readonly string[]): URL | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !allowedHosts.includes(url.hostname.toLowerCase()) ||
      url.username || url.password) return null;
    return url;
  } catch { return null; }
}

export function isQualifiedVisit(input: { pageVisibleMs: number; interacted: boolean }): boolean {
  return Number.isFinite(input.pageVisibleMs) && input.pageVisibleMs >= 5000 && input.interacted;
}
