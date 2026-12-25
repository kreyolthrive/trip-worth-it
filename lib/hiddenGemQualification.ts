/**
 * Editorial triage only. A score never grants publication, payment priority,
 * sponsorship, driver earnings, or merchant partnership status.
 */
export type HiddenGemScores = {
  quality: number;
  limitedVisibility: number;
  authenticity: number;
  customerExperience: number;
  riderRelevance: number;
};

export type HiddenGemEvidence = {
  independentlyOwned: boolean;
  currentOperationsVerified: boolean;
  publishedFactsVerified: boolean;
  qualityEvidenceReviewed: boolean;
  visibilityEvidenceReviewed: boolean;
  editorialHumanApproved: boolean;
};

export type HiddenGemDecision =
  | { status: "research_pending"; score: null; reasons: string[] }
  | { status: "editorial_review"; score: number; meetsProvisionalThreshold: boolean; reasons: string[] }
  | { status: "eligible_for_publication_review"; score: number; meetsProvisionalThreshold: true; reasons: string[] };

/** All five dimensions must be independently evidenced before a score exists. */
export function evaluateHiddenGem(
  scores: Partial<HiddenGemScores>,
  evidence: HiddenGemEvidence,
): HiddenGemDecision {
  const reasons: string[] = [];
  if (!evidence.independentlyOwned) reasons.push("Independent ownership not verified");
  if (!evidence.currentOperationsVerified) reasons.push("Current operations not verified");
  if (!evidence.publishedFactsVerified) reasons.push("Business identity and details not verified");
  if (!evidence.qualityEvidenceReviewed) reasons.push("Quality evidence incomplete");
  if (!evidence.visibilityEvidenceReviewed) reasons.push("Relative visibility evidence incomplete");

  const names = ["quality", "limitedVisibility", "authenticity", "customerExperience", "riderRelevance"] as const;
  for (const name of names) {
    const value = scores[name];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) {
      reasons.push("Invalid or missing score for " + name);
    }
  }
  if (reasons.length) return { status: "research_pending", score: null, reasons };

  const complete = scores as HiddenGemScores;
  const score = Math.round(
    complete.quality * 0.30 +
    complete.limitedVisibility * 0.25 +
    complete.authenticity * 0.20 +
    complete.customerExperience * 0.15 +
    complete.riderRelevance * 0.10,
  );
  const meetsProvisionalThreshold = score >= 75;
  if (!meetsProvisionalThreshold) {
    return {
      status: "editorial_review",
      score,
      meetsProvisionalThreshold: false,
      reasons: ["Below provisional 75-point review threshold"],
    };
  }
  if (!evidence.editorialHumanApproved) {
    return {
      status: "editorial_review",
      score,
      meetsProvisionalThreshold: true,
      reasons: ["Human editorial approval pending"],
    };
  }
  return {
    status: "eligible_for_publication_review",
    score,
    meetsProvisionalThreshold: true,
    reasons: ["Separate publication accuracy and permission review still required"],
  };
}
