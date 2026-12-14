import { describe, it, expect } from "vitest";
import { miamiPublicCatalog, getMiamiCatalogSections, isPilotPartner, getPilotProspectCandidates, CORE_CATEGORIES, listBusinessesServingCounty, isEligibleForPilotPublication } from "./miamiCatalog";
describe("Miami business publication safeguards", () => {
  it("has only uniquely identified official-source listings", () => {
    expect(new Set(miamiPublicCatalog.map(b => b.slug)).size).toBe(miamiPublicCatalog.length);
    for (const business of miamiPublicCatalog) {
      expect(business.href).toMatch(/^https:\/\//);
      expect(business.sourceUrl).toMatch(/^https:\/\//);
      expect(business.name.length).toBeGreaterThan(2);
    }
  });
  it("never fabricates partner status or promotion on outreach candidates", () => {
    expect(miamiPublicCatalog.filter(isPilotPartner).map(b => b.slug)).toEqual(["the-compere-touch"]);
    expect(miamiPublicCatalog.filter(b => !isPilotPartner(b)).every(b => !b.offer)).toBe(true);
  });
  it("preserves six core categories independently of optional retail", () => {
    expect(CORE_CATEGORIES).toEqual([
      "Food & Restaurants", "Beauty / Barber", "Auto / Mechanic",
      "Tax / Legal", "Care & Recovery", "Events / Attractions",
    ]);
  });
  it("explicitly scopes every pilot listing to Miami-Dade and Broward", () => {
    for (const listing of miamiPublicCatalog) {
      expect(["Miami-Dade", "Broward"]).toContain(listing.county);
      expect(listing.city.length).toBeGreaterThan(1);
      expect(["local", "countywide"]).toContain(listing.serviceReach);
      expect(["local_business", "regional_provider"]).toContain(listing.listingType);
      expect(isEligibleForPilotPublication(listing)).toBe(true);
      expect(listing.serviceCounties).toContain(listing.county);
    }
    expect(miamiPublicCatalog.filter(b => b.serviceReach === "statewide")).toHaveLength(0);
  });
  it("includes the real two-county care provider in both county filters", () => {
    const miami = listBusinessesServingCounty("Miami-Dade");
    const broward = listBusinessesServingCounty("Broward");
    expect(miami.some(b => b.slug === "the-compere-touch")).toBe(true);
    expect(broward.some(b => b.slug === "the-compere-touch")).toBe(true);
    expect(miami.some(b => b.slug === "calusa-coffee-roasters")).toBe(false);
    expect(broward.some(b => b.slug === "calusa-coffee-roasters")).toBe(true);
    expect(broward.some(b => b.slug === "versailles-restaurant")).toBe(false);
  });
  it("contains no placeholder businesses and renders all real listings", () => {
    const names = miamiPublicCatalog.map(b=>b.name).join(" ");
    expect(names).not.toMatch(/Island Bites|QuickFix Phone|Fresh Line Barber|Magic City Tacos/);
    expect(getMiamiCatalogSections().flatMap(s=>s.listings)).toHaveLength(miamiPublicCatalog.length);
    expect(getPilotProspectCandidates().every(b => b.directoryRole !== "landmark" && b.pilotStatus === "unclaimed")).toBe(true);
    expect(miamiPublicCatalog).toHaveLength(27);
    expect(getMiamiCatalogSections().some(section => section.id === "shopping-local-finds")).toBe(true);
    const landmarks = miamiPublicCatalog.filter(b => b.directoryRole === "landmark");
    expect(landmarks).toHaveLength(5);
    for (const slug of ["vizcaya-museum-gardens", "perez-art-museum-miami"]) {
      expect(landmarks.some(b => b.slug === slug)).toBe(true);
    }
    for (const slug of ["miami-culinary-tours","food-tours-in-miami","leader-service","riverfront-gondola-tours","calusa-coffee-roasters","maggies-favorite"]) {
      expect(miamiPublicCatalog.some(business => business.slug === slug)).toBe(true);
    }
  });
});
