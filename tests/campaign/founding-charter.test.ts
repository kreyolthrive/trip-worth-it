import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync("components/RideDiscoveryExperience.tsx", "utf8");
const charter = source.slice(source.indexOf('id="our-story"'), source.indexOf("<footer"));

describe("public founding charter", () => {
  it("offers a direct link from the hero and keeps discovery and surveys ahead of the charter", () => {
    expect(source.match(/id="our-story"/g)).toHaveLength(1);
    expect(source).toContain('href="#our-story"');
    expect(source).toContain("Why we built this");
    expect(source.indexOf('aria-labelledby="mood-heading"')).toBeLessThan(source.indexOf('id="our-story"'));
    expect(source.indexOf('id="passenger-feedback"')).toBeLessThan(source.indexOf('id="our-story"'));
    expect(charter).toContain('aria-labelledby="our-story-heading"');
    expect(charter).toContain('id="our-story-heading"');
  });

  it("spells out the purpose, mission, vision and every agreed value", () => {
    for (const copy of [
      "Give remarkable independent businesses the recognition they deserve.",
      "passion, compassion and purpose",
      "Build a nationwide discovery platform",
      "Excellence", "Authenticity", "Compassion", "Fair opportunity",
      "Integrity", "Community", "Sustainability",
    ]) expect(charter).toContain(copy);
  });

  it("makes free organic discovery and independence part of the public pledge", () => {
    expect(charter).toContain("Visibility should be earned, not bought.");
    expect(charter).toContain("Never require payment to qualify for organic discovery.");
    expect(charter).toContain("No subscription, advertising budget or commercial relationship should compromise our business selection criteria or influence organic recommendations.");
    expect(charter).toContain("any future paid tools must create additional value, not purchase organic visibility.");
  });

  it("presents national expansion as an ambition and does not change pilot safeguards", () => {
    expect(charter).toContain("We are preparing to begin in South Florida");
    expect(charter).toContain("Our ambition is to bring meaningful discovery beyond the car");
    expect(charter).toContain('href="#mood-heading"');
    expect(charter).toContain('href="/nominate"');
    expect(source).toContain("Independent public listings are not endorsements or evidence of a pilot partnership.");
    expect(source).toContain("An outbound click does not prove a purchase, and scanning a QR code does not earn a driver a reward.");
    expect(source).toContain("The quality of their work should matter more than the size of their advertising budget.");
    expect(source).toContain("Discover hidden gems, experience their craft, and support independent businesses.");
  });
});
