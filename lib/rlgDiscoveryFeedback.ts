export const noveltyAnswers = ["new", "known_learned", "not_this_time"] as const;
export const intentAnswers = ["yes", "maybe", "no"] as const;
export type NoveltyAnswer = typeof noveltyAnswers[number];
export type IntentAnswer = typeof intentAnswers[number];
export type DiscoveryFeedback = { businessSlug: string; novelty: NoveltyAnswer | null; intent: IntentAnswer | null };

/** Strict allowlist: no free text, identity, placement or monetary fields. */
export function parseDiscoveryFeedback(input: unknown): DiscoveryFeedback | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const data = input as Record<string, unknown>;
  if (Object.keys(data).some(key => !["businessSlug", "novelty", "intent"].includes(key))) return null;
  if (typeof data.businessSlug !== "string" || !/^[a-z0-9][a-z0-9-]{0,99}$/.test(data.businessSlug)) return null;
  if (data.novelty !== null && !noveltyAnswers.includes(data.novelty as NoveltyAnswer)) return null;
  if (data.intent !== null && !intentAnswers.includes(data.intent as IntentAnswer)) return null;
  if (data.novelty === null && data.intent === null) return null;
  return { businessSlug: data.businessSlug, novelty: data.novelty as NoveltyAnswer | null, intent: data.intent as IntentAnswer | null };
}

export function responseRate(numerator: number, denominator: number): string {
  return denominator ? Math.round(numerator / denominator * 100) + "%" : "Not enough responses";
}
