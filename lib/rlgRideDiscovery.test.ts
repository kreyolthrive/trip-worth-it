import { describe, expect, it } from "vitest";
import { discoverPlaces, discoveryPool, surprisePlace, type DiscoveryPlace } from "./rlgRideDiscovery";
import { FOUNDING_CANDIDATES, approvedFoundingCandidates, foundingCollectionEnabled, toFoundingDiscoveryPlace } from "./rlgFoundingCollection";

const catalog: DiscoveryPlace[] = [
  { slug: "sanguich-calle-ocho", name: "Sanguich", description: "Sandwiches", category: "Food & Restaurants",
    city: "Miami", county: "Miami-Dade", imageUrl: null, imageAlt: "", partnerApproved: false },
  { slug: "calusa-coffee-roasters", name: "Calusa", description: "Coffee", category: "Food & Restaurants",
    city: "Oakland Park", county: "Broward", imageUrl: null, imageAlt: "", partnerApproved: false },
  { slug: "riverfront-gondola-tours", name: "Riverfront", description: "Boat ride", category: "Events / Attractions",
    city: "Fort Lauderdale", county: "Broward", imageUrl: null, imageAlt: "", partnerApproved: false },
  { slug: "coast-boutique", name: "Coast", description: "Local shop", category: "Shopping & Local Finds",
    city: "Lauderdale-by-the-Sea", county: "Broward", imageUrl: null, imageAlt: "", partnerApproved: false },
];

describe("ride-connected local discovery editorial selector", () => {
  it("filters by a user-selected county, never requiring a ride destination", () => {
    const result = discoverPlaces(catalog, { county: "Broward", mood: "all" });
    expect(result.map((place) => place.slug)).toEqual([
      "calusa-coffee-roasters", "riverfront-gondola-tours", "coast-boutique",
    ]);
    expect(result.every((place) => place.county === "Broward")).toBe(true);
  });

  it("filters by mood using editorial tags without sponsored scoring", () => {
    const result = discoverPlaces(catalog, { county: "all", mood: "hungry" });
    expect(result.map((place) => place.slug)).toEqual([
      "sanguich-calle-ocho", "calusa-coffee-roasters",
    ]);
  });

  it("does not fabricate recommendations when a county/mood combination has no match", () => {
    expect(discoverPlaces(catalog, { county: "Miami-Dade", mood: "romantic" })).toEqual([]);
  });

  it("honors an explicit city within the selected county and mood", () => {
    expect(discoverPlaces(catalog, { county: "Broward", city: "Oakland Park", mood: "hungry" }))
      .toEqual([catalog[1]]);
    expect(discoverPlaces(catalog, { county: "Miami-Dade", city: "Oakland Park", mood: "all" }))
      .toEqual([]);
    expect(discoverPlaces(catalog, { county: "Broward", city: "Oakland Park", mood: "romantic" }))
      .toEqual([]);
  });

  it("shares the general discovery window across categories without a paid boost", () => {
    const food = Array.from({ length: 8 }, (_, index) => ({
      ...catalog[0], slug: "food-" + index,
    }));
    const result = discoverPlaces([...food, catalog[2], catalog[3]], { county: "all", mood: "all" });
    expect(result).toHaveLength(5);
    expect(result.slice(0, 3).map((place) => place.category)).toEqual([
      "Food & Restaurants", "Events / Attractions", "Shopping & Local Finds",
    ]);
  });

  it("caps results to five even if callers request more", () => {
    const longCatalog = Array.from({ length: 12 }, (_, index) => ({
      ...catalog[0], slug: "catalog-" + index,
    }));
    expect(discoverPlaces(longCatalog, { county: "all", mood: "all", limit: 100 })).toHaveLength(5);
  });

  it("rotates every eligible listing before repeating, even beyond the first five", () => {
    const all = Array.from({ length: 12 }, (_, index) => ({ ...catalog[0], slug: "pool-" + index }));
    const eligible = discoveryPool(all, { county: "all", mood: "all" });
    const cycle = eligible.map((_, i) => surprisePlace(eligible, i)?.slug);
    expect(new Set(cycle).size).toBe(12);
    expect(surprisePlace(eligible, 12)?.slug).toBe(cycle[0]);
    expect(discoverPlaces(all, { county: "all", mood: "all" })).toHaveLength(5);
  });

  it("keeps the founding shortlist unpublished without explicit current approval", () => {
    expect(FOUNDING_CANDIDATES).toHaveLength(12);
    expect(new Set(FOUNDING_CANDIDATES.map((p) => p.slug)).size).toBe(12);
    expect(approvedFoundingCandidates(new Set())).toEqual([]);
    const approved = approvedFoundingCandidates(new Set(["foxy-studio", "unrelated"]));
    expect(approved.map((p) => p.slug)).toEqual(["foxy-studio"]);
    const place = toFoundingDiscoveryPlace(approved[0]);
    const unapproved = { ...place, slug: "unapproved", partnerApproved: false };
    expect(discoveryPool([place, unapproved, ...catalog], { county: "all", mood: "creative", collection: "founding" })).toEqual([place]);
    expect(foundingCollectionEnabled("preview", "production")).toBe(false);
    expect(foundingCollectionEnabled("preview", "preview")).toBe(true);
    expect(foundingCollectionEnabled(undefined, "preview")).toBe(false);
  });

  it("supports creative, cultural, beauty and nature moods", () => {
    const sample = FOUNDING_CANDIDATES.map(toFoundingDiscoveryPlace);
    for (const [mood, slug] of [["creative","foxy-studio"],["cultural","found-sound-records"],["beauty","royal-trends-natural-hair-salon"],["nature","salty-soul-adventures"]] as const) {
      expect(discoveryPool(sample, { county: "all", mood }).some((p) => p.slug === slug)).toBe(true);
    }
  });

  it("rotates Surprise Me only through eligible results and safely handles empty pools", () => {
    const eligible = discoverPlaces(catalog, { county: "Broward", mood: "all" });
    expect(surprisePlace(eligible, 0)?.slug).toBe("calusa-coffee-roasters");
    expect(surprisePlace(eligible, 1)?.slug).toBe("riverfront-gondola-tours");
    expect(surprisePlace(eligible, 3)?.slug).toBe("calusa-coffee-roasters");
    expect(surprisePlace([], 0)).toBeNull();
  });
});
