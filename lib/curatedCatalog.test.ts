import { describe, expect, it } from "vitest";
import { CURATED_MAX_PER_CATEGORY, getCuratedCatalog, getCuratedCatalogSections } from "./curatedCatalog";
import { miamiPublicCatalog } from "./miamiCatalog";
describe("curated rider guide", () => {
  it("shows a small selection without deleting catalog entries", () => {
    const curated = getCuratedCatalog();
    expect(curated.length).toBeLessThan(miamiPublicCatalog.length);
    expect(miamiPublicCatalog).toHaveLength(27);
    expect(new Set(curated.map(x => x.slug)).size).toBe(curated.length);
    expect(getCuratedCatalogSections().every(section => section.listings.length <= CURATED_MAX_PER_CATEGORY)).toBe(true);
  });
  it("retains The Compere Touch and a mix of Miami-Dade and Broward", () => {
    const curated = getCuratedCatalog();
    expect(curated.some(x => x.slug === "the-compere-touch")).toBe(true);
    expect(curated.some(x => x.county === "Miami-Dade")).toBe(true);
    expect(curated.some(x => x.county === "Broward")).toBe(true);
  });
});
