import { describe, expect, it } from "vitest";
import {
  selectRiderDiscoveries,
  type RiderDiscoveryPick,
} from "./riderDiscovery";

const picks: RiderDiscoveryPick[] = [
  { slug: "coffee-a", name: "Coffee A", category: "Food & Restaurants", description: "Coffee", city: "Miami", county: "Miami-Dade", pilotStatus: "unclaimed" },
  { slug: "coffee-b", name: "Coffee B", category: "Food & Restaurants", description: "Coffee", city: "Miami", county: "Miami-Dade", pilotStatus: "unclaimed" },
  { slug: "museum", name: "Museum", category: "Events / Attractions", description: "Art", city: "Miami", county: "Miami-Dade", pilotStatus: "unclaimed" },
  { slug: "boutique", name: "Boutique", category: "Shopping & Local Finds", description: "Shop", city: "Plantation", county: "Broward", pilotStatus: "unclaimed" },
  { slug: "tour", name: "Tour", category: "Events / Attractions", description: "Experience", city: "Fort Lauderdale", county: "Broward", pilotStatus: "unclaimed" },
];

describe("ride-first curated discovery", () => {
  it("shows a small mix of categories by default", () => {
    const result = selectRiderDiscoveries(picks, "all", "all");
    expect(result).toHaveLength(4);
    expect(new Set(result.map((pick) => pick.category)).size).toBeGreaterThan(1);
  });

  it("applies mood and county together", () => {
    const result = selectRiderDiscoveries(picks, "hungry", "Miami-Dade");
    expect(result.map((pick) => pick.slug)).toEqual(["coffee-a", "coffee-b"]);
  });

  it("does not claim a recommendation where there are no matches", () => {
    expect(selectRiderDiscoveries(picks, "shopping", "Miami-Dade")).toEqual([]);
  });

  it("rotates a single eligible surprise without pretending to use AI", () => {
    const first = selectRiderDiscoveries(picks, "surprise", "Broward", 0);
    const second = selectRiderDiscoveries(picks, "surprise", "Broward", 1);
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(first[0]?.slug).not.toBe(second[0]?.slug);
  });

  it("never mutates the original curated catalog order", () => {
    const original = picks.map((pick) => pick.slug);
    selectRiderDiscoveries(picks, "all", "all");
    expect(picks.map((pick) => pick.slug)).toEqual(original);
  });
});
