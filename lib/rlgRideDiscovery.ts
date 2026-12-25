export const DISCOVERY_MOODS = [
  { id: "hungry", label: "Hungry", emoji: "🍽️" },
  { id: "adventurous", label: "Adventurous", emoji: "🎨" },
  { id: "relaxing", label: "Relaxing", emoji: "🌿" },
  { id: "romantic", label: "Romantic", emoji: "💛" },
  { id: "shopping", label: "Shopping", emoji: "🛍️" },
  { id: "curious", label: "Curious", emoji: "✨" },
  { id: "creative", label: "Creative", emoji: "🎨" },
  { id: "cultural", label: "Culture", emoji: "🎵" },
  { id: "beauty", label: "Beauty & care", emoji: "💆" },
  { id: "nature", label: "Nature", emoji: "🌿" },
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
  foundingCollection?: boolean;
  whyDiscover?: string;
  businessStory?: string;
};

const editorialMoods: Record<string, readonly DiscoveryMood[]> = {
  "sanguich-calle-ocho": ["hungry", "curious"],
  "maggies-favorite": ["hungry", "relaxing"],
  "calusa-coffee-roasters": ["hungry", "relaxing", "curious"],
  "riverfront-gondola-tours": ["romantic", "adventurous", "relaxing", "nature"],
  "south-florida-food-tour": ["hungry", "adventurous", "curious"],
  "chateau-bloom": ["romantic", "shopping"],
  "coast-boutique": ["shopping", "curious", "creative"],
  "fixed-finery-permanent-jewelry": ["shopping", "romantic", "curious"],
  "books-books-coral-gables": ["shopping", "relaxing", "curious", "cultural"],
  "the-compere-touch": ["relaxing"],
  "leader-service": ["curious"],
  "broward-locksmith-inc": ["curious"],
};

const moodCategories: Record<DiscoveryMood, readonly string[]> = {
  hungry: ["Food & Restaurants"],
  adventurous: ["Events / Attractions", "Creative Experiences", "Nature & Adventure"],
  relaxing: ["Care & Recovery", "Food & Restaurants", "Beauty & Self-Care", "Nature & Adventure"],
  romantic: ["Events / Attractions", "Shopping & Local Finds", "Specialty Gifts", "Creative Experiences"],
  shopping: ["Shopping & Local Finds", "Artisan & Boutique", "Specialty Gifts", "Books, Music & Culture"],
  curious: ["Events / Attractions", "Shopping & Local Finds", "Food & Restaurants", "Creative Experiences", "Artisan & Boutique", "Books, Music & Culture", "Nature & Adventure"],
  creative: ["Creative Experiences", "Artisan & Boutique"],
  cultural: ["Books, Music & Culture"],
  beauty: ["Beauty & Self-Care", "Beauty / Barber"],
  nature: ["Nature & Adventure"],
};

type DiscoveryOptions = { county: DiscoveryCounty | "all"; mood: DiscoveryMood | "all"; city?: string; collection?: "all" | "founding"; limit?: number; rotation?: number };

/** Complete eligible pool, category-balanced and independent of payment or marketing budget. */
export function discoveryPool(places: readonly DiscoveryPlace[], options: DiscoveryOptions): DiscoveryPlace[] {
  const filtered = places.filter((place) =>
    (options.collection !== "founding" || (place.foundingCollection === true && place.partnerApproved)) &&
    (options.county === "all" || place.county === options.county) &&
    (!options.city || place.city === options.city) &&
    (options.mood === "all" ||
      (editorialMoods[place.slug]?.includes(options.mood) ??
        moodCategories[options.mood].includes(place.category)))
  );
  const byCategory = new Map<string, DiscoveryPlace[]>();
  for (const place of filtered) {
    const group = byCategory.get(place.category) ?? [];
    group.push(place);
    byCategory.set(place.category, group);
  }
  // Rotate categories and their members on a UTC day cadence, never on payment.
  const rotation = Number.isSafeInteger(options.rotation) && (options.rotation ?? 0) >= 0 ? options.rotation! : 0;
  function rotate<T>(items: T[]): T[] {
    if (!items.length) return items;
    const offset = rotation % items.length;
    return [...items.slice(offset), ...items.slice(0, offset)];
  }
  const groups = rotate([...byCategory.values()].map(rotate));
  const balanced: DiscoveryPlace[] = [];
  for (let round = 0; balanced.length < filtered.length; round++) {
    for (const group of groups) {
      if (group[round]) balanced.push(group[round]);
    }
  }
  return balanced;
}

/** The visible first page stays capped; the full pool supports pagination and Surprise Me. */
export function discoverPlaces(places: readonly DiscoveryPlace[], options: DiscoveryOptions): DiscoveryPlace[] {
  const requested = options.limit ?? 5;
  const limit = Number.isFinite(requested) ? Math.max(0, Math.min(Math.floor(requested), 5)) : 5;
  return discoveryPool(places, options).slice(0, limit);
}

/** Rotate deterministically through the eligible area/mood pool on successive taps. */
export function surprisePlace(places: readonly DiscoveryPlace[], index: number): DiscoveryPlace | null {
  if (!places.length) return null;
  const safeIndex = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0;
  return places[safeIndex % places.length];
}

