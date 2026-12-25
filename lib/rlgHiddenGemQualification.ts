/**
 * Hidden Gems qualification is an editorial decision, not a star rating or a
 * paid ranking. Never auto-publish from this score; approval remains human-led.
 */
export type HiddenGemDimensions = {
  quality: number | null;
  visibility: number | null;
  uniqueness: number | null;
  experience: number | null;
  riderFit: number | null;
};

export type HiddenGemGates = {
  independentlyOwned: boolean;
  operatingVerified: boolean;
  sourceEvidenceVerified: boolean;
  safetyAndComplianceReviewed: boolean;
  editorialReviewerApproved: boolean;
};

export const HIDDEN_GEM_WEIGHTS = {
  quality: 30,
  visibility: 25,
  uniqueness: 20,
  experience: 15,
  riderFit: 10,
} as const;
export const PROVISIONAL_HIDDEN_GEM_THRESHOLD = 75;

function isEvidenceBasedScore(value: number | null): value is number {
  return typeof value === "number" && Number.isFinite(value)
    && value >= 0 && value <= 100;
}

export type HiddenGemAssessment = {
  score: number | null;
  eligibleForEditorialReview: boolean;
  approvedForPublication: boolean;
  blockers: string[];
};

/** Partial scores cannot become ranks; commercial relationships cannot boost them. */
export function assessHiddenGem(
  dimensions: HiddenGemDimensions,
  gates: HiddenGemGates
): HiddenGemAssessment {
  const blockers: string[] = [];
  for (const key of Object.keys(HIDDEN_GEM_WEIGHTS) as (keyof HiddenGemDimensions)[]) {
    if (!isEvidenceBasedScore(dimensions[key])) {
      blockers.push(`Missing or invalid evidence for ${key}`);
    }
  }
  if (!gates.independentlyOwned) blockers.push("Independent ownership unverified");
  if (!gates.operatingVerified) blockers.push("Operating location unverified");
  if (!gates.sourceEvidenceVerified) blockers.push("Source evidence not reviewed");
  if (!gates.safetyAndComplianceReviewed) blockers.push("Safety and compliance review missing");

  const scored = Object.keys(HIDDEN_GEM_WEIGHTS).every(
    (key) => isEvidenceBasedScore(dimensions[key as keyof HiddenGemDimensions])
  );
  const score = scored
    ? Math.round(
        (dimensions.quality! * HIDDEN_GEM_WEIGHTS.quality +
          dimensions.visibility! * HIDDEN_GEM_WEIGHTS.visibility +
          dimensions.uniqueness! * HIDDEN_GEM_WEIGHTS.uniqueness +
          dimensions.experience! * HIDDEN_GEM_WEIGHTS.experience +
          dimensions.riderFit! * HIDDEN_GEM_WEIGHTS.riderFit) / 100
      )
    : null;
  const eligibleForEditorialReview = blockers.length === 0 &&
    score !== null && score >= PROVISIONAL_HIDDEN_GEM_THRESHOLD;
  if (score !== null && score < PROVISIONAL_HIDDEN_GEM_THRESHOLD) {
    blockers.push("Provisional qualification score below threshold");
  }
  if (!gates.editorialReviewerApproved) {
    blockers.push("Editorial reviewer approval required");
  }
  return {
    score,
    eligibleForEditorialReview,
    approvedForPublication: eligibleForEditorialReview && gates.editorialReviewerApproved,
    blockers,
  };
}
