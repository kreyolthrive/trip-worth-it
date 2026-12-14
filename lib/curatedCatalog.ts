import { getMiamiCatalogSections, miamiPublicCatalog, type MiamiBusiness } from "./miamiCatalog";

/**
 * Editorial pilot picks are intentionally capped. The full directory remains
 * available separately; curation does not remove real businesses from the catalog.
 * These are not merchant partnerships, paid ranks or measured quality scores.
 */
export const curatedSlugsByCategory: Record<string, readonly string[]> = {
  "Food & Restaurants": [
    "versailles-restaurant", "sanguich-calle-ocho",
    "maggies-favorite", "calusa-coffee-roasters",
  ],
  "Auto / Mechanic": ["leader-service", "broward-locksmith-inc"],
  "Care & Recovery": ["the-compere-touch"],
  "Events / Attractions": [
    "vizcaya-museum-gardens", "riverfront-gondola-tours",
    "south-florida-food-tour", "wynwood-walls",
  ],
  "Shopping & Local Finds": [
    "chateau-bloom", "coast-boutique",
    "fixed-finery-permanent-jewelry", "books-books-coral-gables",
  ],
};

export const CURATED_MAX_PER_CATEGORY = 5;

export function getCuratedCatalog(businesses: MiamiBusiness[] = miamiPublicCatalog) {
  const bySlug = new Map(businesses.map(business => [business.slug, business]));
  const picks: MiamiBusiness[] = [];
  for (const [category, slugs] of Object.entries(curatedSlugsByCategory)) {
    for (const slug of slugs.slice(0, CURATED_MAX_PER_CATEGORY)) {
      const business = bySlug.get(slug);
      if (business && business.category === category) picks.push(business);
    }
  }
  return picks;
}

export function getCuratedCatalogSections(businesses = miamiPublicCatalog) {
  return getMiamiCatalogSections(getCuratedCatalog(businesses));
}
