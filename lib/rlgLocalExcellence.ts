/** Qualification uses evidence, not popularity, subscription status or price. */
export const excellenceCriteria = [
  { key: "quality", label: "Quality of services or products", weight: 25 },
  { key: "experience", label: "Customer experience", weight: 20 },
  { key: "distinctiveness", label: "Authenticity and distinctiveness", weight: 20 },
  { key: "independence", label: "Independence and local ownership", weight: 15 },
  { key: "professionalism", label: "Integrity and professionalism", weight: 10 },
  { key: "discovery", label: "Potential for meaningful discovery", weight: 10 },
] as const;
export const qualificationThreshold = 75;
export type Criterion = typeof excellenceCriteria[number]["key"];
export type Qualification = {
  scores: Record<Criterion, number>;
  identityVerified: boolean;
  operatingVerified: boolean;
  geographyVerified: boolean;
  independentVerified: boolean;
  credentialsCleared: boolean; // verified or documented not applicable
  consentVerified: boolean;
  evidence: string;
};
export function assessExcellence(review: Qualification): { score: number; eligibleForHumanApproval: boolean } {
  const score = excellenceCriteria.reduce((total, { key, weight }) => {
    const value = review.scores[key];
    if (!Number.isInteger(value) || value < 0 || value > 5) throw new Error("Invalid criterion score");
    return total + value * weight / 5;
  }, 0);
  return { score, eligibleForHumanApproval: score >= qualificationThreshold &&
    review.identityVerified === true && review.operatingVerified === true &&
    review.geographyVerified === true && review.independentVerified === true &&
    review.credentialsCleared === true && review.consentVerified === true &&
    typeof review.evidence === "string" && review.evidence.trim().length >= 20 };
}
export const visibilityPledge = "Exceptional businesses deserve exceptional visibility, regardless of their marketing budget.";
