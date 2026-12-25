import type { MiamiBusiness } from "./miamiCatalog";

export type RiderMood =
  | "all"
  | "hungry"
  | "adventure"
  | "relax"
  | "romantic"
  | "shopping"
  | "surprise";

export type DiscoveryCounty = "all" | "Miami-Dade" | "Broward";

export type RiderDiscoveryPick = Pick<
  MiamiBusiness,
  | "slug"
  | "name"
  | "category"
  | "description"
  | "city"
  | "county"
  | "address"
  | "imageUrl"
  | "pilotStatus"
>;

const moodCategories: Record<Exclude<RiderMood, "all" | "surprise">, readonly string[]> = {
  hungry: ["Food & Restaurants"],
  adventure: ["Events / Attractions"],
  relax: ["Events / Attractions", "Food & Restaurants"],
  romantic: ["Food & Restaurants", "Events / Attractions", "Shopping & Local Finds"],
  shopping: ["Shopping & Local Finds"],
};

/** Curated suggestions, not an AI model or a paid-placement ranking. */
export function selectRiderDiscoveries(
  listings: readonly RiderDiscoveryPick[],
  mood: RiderMood,
  county: DiscoveryCounty,
  surpriseIndex = 0,
  limit = 4
): RiderDiscoveryPick[] {
  const eligible = listings.filter(
    (item) => county === "all" || item.county === county
  );
  const categories =
    mood === "all" || mood === "surprise" ? null : moodCategories[mood];
  const filtered = categories
    ? eligible.filter((item) => categories.includes(item.category))
    : eligible;
  if (filtered.length === 0 || limit <= 0) return [];
  if (mood === "surprise") {
    const index = ((surpriseIndex % filtered.length) + filtered.length) % filtered.length;
    return [filtered[index]];
  }

  // Round-robin keeps the initial screen from becoming a food-only directory.
  const groups = new Map<string, RiderDiscoveryPick[]>();
  for (const item of filtered) {
    const group = groups.get(item.category) ?? [];
    group.push(item);
    groups.set(item.category, group);
  }
  const result: RiderDiscoveryPick[] = [];
  while (result.length < limit && [...groups.values()].some((group) => group.length)) {
    for (const group of groups.values()) {
      const next = group.shift();
      if (next) result.push(next);
      if (result.length >= limit) break;
    }
  }
  return result;
}
