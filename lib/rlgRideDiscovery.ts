export const DISCOVERY_MOODS = [
  { id: "hungry", label: "Hungry", emoji: "🍽️" },
  { id: "adventurous", label: "Adventurous", emoji: "🎨" },
  { id: "relaxing", label: "Relaxing", emoji: "🌿" },
  { id: "romantic", label: "Romantic", emoji: "💛" },
  { id: "shopping", label: "Shopping", emoji: "🛍️" },
  { id: "curious", label: "Curious", emoji: "✨" },
] as const;

export type DiscoveryMood = (typeof DISCOVERY_MOODS)[number]["id"];
export type DiscoveryCounty = "Miami-Dade" | "Broward";
export type DiscoveryPlace = {
  slug: string;
  name: string;
  description: string;
  category: string;
  city: string;
  county: DiscoveryCounty;
  imageUrl: string | null;
  imageAlt: string;
  partnerApproved: boolean;
};

const editorialMoods: Record<string, readonly DiscoveryMood[]> = {
  "sanguich-calle-ocho": ["hungry", "curious"],
  "maggies-favorite": ["hungry", "relaxing"],
  "calusa-coffee-roasters": ["hungry", "relaxing", "curious"],
  "riverfront-gondola-tours": ["romantic", "adventurous", "relaxing"],
  "south-florida-food-tour": ["hungry", "adventurous", "curious"],
  "chateau-bloom": ["romantic", "shopping"],
  "coast-boutique": ["shopping", "curious"],
  "fixed-finery-permanent-jewelry": ["shopping", "romantic", "curious"],
  "books-books-coral-gables": ["shopping", "relaxing", "curious"],
  "the-compere-touch": ["relaxing"],
  "leader-service": ["curious"],
  "broward-locksmith-inc": ["curious"],
};

const moodCategories: Record<DiscoveryMood, readonly string[]> = {
  hungry: ["Food & Restaurants"],
  adventurous: ["Events / Attractions"],
  relaxing: ["Care & Recovery", "Food & Restaurants"],
  romantic: ["Events / Attractions", "Shopping & Local Finds"],
  shopping: ["Shopping & Local Finds"],
  curious: ["Events / Attractions", "Shopping & Local Finds", "Food & Restaurants"],
};

/** Deterministic, non-paid editorial sorting. No location permission, user identity, or inferred trip data. */
export function discoverPlaces(
  places: readonly DiscoveryPlace[],
  options: { county: DiscoveryCounty | "all"; mood: DiscoveryMood | "all"; city?: string; limit?: number }
): DiscoveryPlace[] {
  const requested = options.limit ?? 5;
  const limit = Number.isFinite(requested) ? Math.max(0, Math.min(Math.floor(requested), 5)) : 5;
  const filtered = places.filter((place) =>
    (options.county === "all" || place.county === options.county) &&
    (!options.city || place.city === options.city) &&
    (options.mood === "all" ||
      (editorialMoods[place.slug]?.includes(options.mood) ??
        moodCategories[options.mood].includes(place.category)))
  );
  // In the general discovery view, share the small result window across
  // categories rather than filling it from the first category in catalog order.
  if (options.mood !== "all") return filtered.slice(0, limit);
  const byCategory = new Map<string, DiscoveryPlace[]>();
  for (const place of filtered) {
    const group = byCategory.get(place.category) ?? [];
    group.push(place);
    byCategory.set(place.category, group);
  }
  const balanced: DiscoveryPlace[] = [];
  for (let round = 0; balanced.length < Math.min(limit, filtered.length); round++) {
    for (const group of byCategory.values()) {
      if (group[round]) balanced.push(group[round]);
      if (balanced.length >= limit) break;
    }
  }
  return balanced;
}

/** Rotate deterministically through the eligible area/mood pool on successive taps. */
export function surprisePlace(places: readonly DiscoveryPlace[], index: number): DiscoveryPlace | null {
  if (!places.length) return null;
  const safeIndex = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  return places[safeIndex % places.length];
}
