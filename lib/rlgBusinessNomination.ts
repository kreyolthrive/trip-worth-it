export const nominationCategories = ["Creative Experiences", "Artisan & Boutique", "Books, Music & Culture", "Beauty & Self-Care", "Specialty Gifts", "Nature & Adventure", "Other non-food business"] as const;
export type Nomination = { businessName: string; city: string; county: "Miami-Dade" | "Broward"; category: typeof nominationCategories[number]; publicWebsite: string; reason: string };
export function validateNomination(value: unknown): Nomination | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const b = value as Record<string, unknown>;
  const limits = {businessName:140,city:100,county:20,category:80,publicWebsite:500,reason:600};
  if (Object.keys(b).length !== Object.keys(limits).length ||
      Object.entries(limits).some(([k,max]) => typeof b[k] !== "string" || !(b[k] as string).trim() || (b[k] as string).trim().length > max)) return null;
  const n = Object.fromEntries(Object.keys(limits).map(k=>[k,(b[k] as string).trim()])) as Nomination;
  if (!["Miami-Dade","Broward"].includes(n.county) || !nominationCategories.includes(n.category) || n.reason.length < 20) return null;
  try { const url = new URL(n.publicWebsite); if (url.protocol !== "https:" || url.username || url.password || url.port || !url.hostname.includes(".") || url.search || url.hash) return null; } catch { return null; }
  return n;
}
