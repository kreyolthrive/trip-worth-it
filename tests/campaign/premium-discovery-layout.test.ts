import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync("components/RideDiscoveryExperience.tsx", "utf8");

describe("premium discovery presentation contracts", () => {
  it("puts the primary discovery action and moods ahead of collection and area filters", () => {
    expect(source).toContain('href="#mood-heading"');
    expect(source.indexOf('aria-labelledby="mood-heading"')).toBeLessThan(source.indexOf('aria-labelledby="collection-heading"'));
    expect(source).toContain("Great businesses deserve to be discovered.");
  });
  it("uses the existing business image only when supplied and avoids fake photo placeholders", () => {
    expect(source).toContain('{place.imageUrl ?');
    expect(source).toContain('src={place.imageUrl} alt={place.imageAlt}');
    expect(source).not.toContain("📍");
    expect(source).toContain("{place.category}");
  });
  it("preserves the existing partner and voluntary survey boundaries", () => {
    expect(source).toContain('eligible.filter(place => place.partnerApproved)');
    expect(source).toContain('surveyVisible && place.partnerApproved');
    expect(source).toContain('Independent public listing · Not a pilot partner');
    expect(source).toContain('previewOnly={!feedbackEnabled}');
  });
});
