import { verifyOutboundProof, type OutboundProof } from "./rlgProof";

export type PersistedOutboundEvent = {
  id: string;
  business_slug: string | null;
  driver_slug: string | null;
  category: string | null;
  created_at: string;
  metadata: Record<string, unknown> | null;
};

/** Only authenticated server-issued, persisted, production, non-QA traffic is merchant evidence. */
export function verifiedMerchantOutboundEvents(
  rows: readonly PersistedOutboundEvent[], signingKey: string,
) {
  if (signingKey.length < 32) return [];
  const seen = new Set<string>();
  return rows.filter(row => {
    if (row.metadata?.source !== "server_redirect" ||
        row.metadata?.environment !== "production" ||
        row.metadata?.test === true ||
        !verifyOutboundProof(row.metadata?.proof, signingKey)) return false;
    const proof = row.metadata.proof as OutboundProof;
    if (proof.businessSlug !== row.business_slug ||
        proof.driverSlug !== (row.driver_slug ?? "") ||
        seen.has(proof.nonce)) return false;
    const issued = Date.parse(proof.timestamp);
    const recorded = Date.parse(row.created_at);
    if (!Number.isFinite(issued) || !Number.isFinite(recorded) ||
        Math.abs(issued - recorded) > 5 * 60_000) return false;
    seen.add(proof.nonce);
    return true;
  });
}
