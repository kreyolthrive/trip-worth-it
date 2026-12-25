import { describe, expect, it } from "vitest";
import { discoverPlaces, surprisePlace, type DiscoveryPlace } from "./rlgRideDiscovery";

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

  it("rotates Surprise Me only through eligible results and safely handles empty pools", () => {
    const eligible = discoverPlaces(catalog, { county: "Broward", mood: "all" });
    expect(surprisePlace(eligible, 0)?.slug).toBe("calusa-coffee-roasters");
    expect(surprisePlace(eligible, 1)?.slug).toBe("riverfront-gondola-tours");
    expect(surprisePlace(eligible, 3)?.slug).toBe("calusa-coffee-roasters");
    expect(surprisePlace([], 0)).toBeNull();
  });
});
