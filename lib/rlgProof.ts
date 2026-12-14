import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";

export type OutboundProof = {
  version: 1;
  nonce: string;
  timestamp: string;
  businessSlug: string;
  driverSlug: string;
  destinationOrigin: string;
  signature: string;
};

function payload(v: Omit<OutboundProof, "signature">): string {
  return JSON.stringify([v.version, v.nonce, v.timestamp, v.businessSlug, v.driverSlug, v.destinationOrigin]);
}

export function issueOutboundProof(
  businessSlug: string, driverSlug: string, destinationOrigin: string, signingKey: string,
): OutboundProof {
  if (signingKey.length < 32) throw new Error("RLG_PROOF_SIGNING_KEY must be at least 32 characters.");
  const unsigned = { version: 1 as const, nonce: randomUUID(), timestamp: new Date().toISOString(), businessSlug, driverSlug, destinationOrigin };
  const signature = createHmac("sha256", signingKey).update(payload(unsigned)).digest("hex");
  return { ...unsigned, signature };
}

export function verifyOutboundProof(value: unknown, signingKey: string): value is OutboundProof {
  if (!value || typeof value !== "object" || signingKey.length < 32) return false;
  const v = value as Record<string, unknown>;
  if (
    v.version !== 1 || typeof v.nonce !== "string" || typeof v.timestamp !== "string" ||
    typeof v.businessSlug !== "string" || typeof v.driverSlug !== "string" ||
    typeof v.destinationOrigin !== "string" || typeof v.signature !== "string" ||
    !/^[a-f0-9]{64}$/i.test(v.signature) || !/^https:\/\//.test(v.destinationOrigin)
  ) return false;
  const unsigned = {
    version: 1 as const, nonce: v.nonce, timestamp: v.timestamp,
    businessSlug: v.businessSlug, driverSlug: v.driverSlug, destinationOrigin: v.destinationOrigin,
  };
  const expected = createHmac("sha256", signingKey).update(payload(unsigned)).digest();
  const actual = Buffer.from(v.signature, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
