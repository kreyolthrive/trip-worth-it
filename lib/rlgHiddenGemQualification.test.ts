import { describe, expect, it } from "vitest";
import {
  assessHiddenGem,
  PROVISIONAL_HIDDEN_GEM_THRESHOLD,
  type HiddenGemDimensions,
  type HiddenGemGates,
} from "./rlgHiddenGemQualification";

const evidence: HiddenGemDimensions = {
  quality: 90, visibility: 80, uniqueness: 80, experience: 90, riderFit: 80,
};
const verified: HiddenGemGates = {
  independentlyOwned: true,
  operatingVerified: true,
  sourceEvidenceVerified: true,
  safetyAndComplianceReviewed: true,
  editorialReviewerApproved: true,
};

describe("Hidden Gem editorial qualification", () => {
  it("requires five evidenced dimensions before calculating any score", () => {
    const r = assessHiddenGem({ ...evidence, visibility: null }, verified);
    expect(r.score).toBeNull();
    expect(r.approvedForPublication).toBe(false);
    expect(r.blockers).toContain("Missing or invalid evidence for visibility");
  });

  it("does not mistake an unreviewed business for a qualifying Hidden Gem", () => {
    const r = assessHiddenGem(evidence, { ...verified, operatingVerified: false });
    expect(r.score).not.toBeNull();
    expect(r.approvedForPublication).toBe(false);
  });

  it("cannot publish without explicit human editorial approval", () => {
    const r = assessHiddenGem(evidence, { ...verified, editorialReviewerApproved: false });
    expect(r.eligibleForEditorialReview).toBe(true);
    expect(r.approvedForPublication).toBe(false);
    expect(r.blockers).toContain("Editorial reviewer approval required");
  });

  it("does not approve quality-poor candidates solely on low visibility", () => {
    const r = assessHiddenGem({ quality: 10, visibility: 100, uniqueness: 20, experience: 10, riderFit: 60 }, verified);
    expect(r.score).toBeLessThan(PROVISIONAL_HIDDEN_GEM_THRESHOLD);
    expect(r.approvedForPublication).toBe(false);
  });

  it("calculates the proposed weighted score only for complete eligible reviews", () => {
    const r = assessHiddenGem(evidence, verified);
    expect(r.score).toBe(85);
    expect(r.eligibleForEditorialReview).toBe(true);
    expect(r.approvedForPublication).toBe(true);
  });

  it("rejects out-of-range or nonfinite claimed evidence scores", () => {
    expect(assessHiddenGem({ ...evidence, quality: 110 }, verified).score).toBeNull();
    expect(assessHiddenGem({ ...evidence, quality: Number.NaN }, verified).approvedForPublication).toBe(false);
  });
});
