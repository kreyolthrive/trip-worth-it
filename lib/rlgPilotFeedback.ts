/** Survey responses are self-reports, never clicks, purchases, or reward evidence. */
export const PASSENGER_QUESTIONS = [
  { key: "newDiscovery", label: "What did you discover today?", options: [["yes", "A business I did not know before"], ["known_learned", "Something new about a business I knew"], ["already_knew", "A familiar business, nothing new"], ["no", "Not this time"]] },
  { key: "visitIntent", label: "Would you consider visiting or contacting it?", options: [["yes", "Yes"], ["maybe", "Maybe"], ["no", "No"]] },
  { key: "usefulness", label: "How useful was this discovery experience?", options: [["very", "Very useful"], ["somewhat", "Somewhat useful"], ["not_useful", "Not useful"]] },
  { key: "returnIntent", label: "Would you use Rider Local Guide again?", options: [["yes", "Yes"], ["maybe", "Maybe"], ["no", "No"]] },
] as const;
export const DRIVER_QUESTIONS = [
  { key: "noticedScans", label: "How often did you observe voluntary QR scans this week?", options: [["never", "Never"], ["occasionally", "Occasionally"], ["frequently", "Frequently"], ["unknown", "Unable to tell"]] },
  { key: "voluntaryInterest", label: "Did riders voluntarily express interest?", options: [["yes", "Yes"], ["no", "No"], ["unknown", "Unable to tell"]] },
  { key: "displayPracticality", label: "How practical was the removable display?", options: [["very", "Very practical"], ["somewhat", "Somewhat practical"], ["needs_improvement", "Needs improvement"]] },
  { key: "continueDisplay", label: "Would you continue displaying the guide?", options: [["yes", "Yes"], ["maybe", "Maybe"], ["no", "No"]] },
  { key: "observedCard", label: "Which message appeared to attract interest?", options: [["a", "A"], ["b", "B"], ["c", "C"], ["unknown", "Unable to tell / only one tested"]] },
] as const;
export type FeedbackKind = "passenger" | "driver";
export type FeedbackInput = { kind: FeedbackKind; answers: Record<string, string>; businessSlug: string | null };
const plain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
export function validateFeedback(value: unknown): FeedbackInput | null {
  if (!plain(value) || !Object.keys(value).every(k => ["kind", "answers", "businessSlug"].includes(k))) return null;
  if (value.kind !== "passenger" && value.kind !== "driver") return null;
  const questions = value.kind === "passenger" ? PASSENGER_QUESTIONS : DRIVER_QUESTIONS;
  if (!plain(value.answers) || Object.keys(value.answers).length !== questions.length) return null;
  const answers: Record<string, string> = {};
  for (const question of questions) {
    const v = value.answers[question.key];
    if (typeof v !== "string" || !question.options.some(([id]) => id === v)) return null;
    answers[question.key] = v;
  }
  const slug = value.businessSlug ?? null;
  if (slug !== null && (value.kind !== "passenger" || typeof slug !== "string" || !/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug))) return null;
  return { kind: value.kind, businessSlug: slug, answers };
}
export type FeedbackRow = { idempotency_key: string; kind: FeedbackKind; business_slug: string | null; answers: unknown; is_qa: boolean; test_run_id: string; occurred_at: string };
/** Deliberately QA-only. Omit identities and do not infer unique people, visits, or revenue. */
export function summarizeQaFeedback(rows: readonly FeedbackRow[], testRunId: string) {
  const seen = new Set<string>();
  const passenger: FeedbackInput[] = [], driver: FeedbackInput[] = [];
  let excluded = 0;
  for (const row of rows) {
    const answer = validateFeedback({ kind: row.kind, businessSlug: row.business_slug, answers: row.answers });
    if (!answer || row.is_qa !== true || !testRunId || row.test_run_id !== testRunId || !row.idempotency_key || seen.has(row.idempotency_key)) { excluded++; continue; }
    seen.add(row.idempotency_key);
    (answer.kind === "passenger" ? passenger : driver).push(answer);
  }
  const detail = (items: FeedbackInput[]) => ({ responses: items.length, newDiscoveries: items.filter(r => r.answers.newDiscovery === "yes").length, learnedSomethingNew: items.filter(r => r.answers.newDiscovery === "known_learned").length, definiteVisitIntent: items.filter(r => r.answers.visitIntent === "yes").length, possibleVisitIntent: items.filter(r => r.answers.visitIntent === "maybe").length, veryUseful: items.filter(r => r.answers.usefulness === "very").length, returnIntentYes: items.filter(r => r.answers.returnIntent === "yes").length });
  return {
    evidence: "QA survey self-report only" as const,
    excluded,
    guide: detail(passenger.filter(r => !r.businessSlug)),
    businesses: [...new Set(passenger.flatMap(r => r.businessSlug ? [r.businessSlug] : []))].sort().map(slug => ({ slug, ...detail(passenger.filter(r => r.businessSlug === slug)) })),
    driverCheckIns: { responses: driver.length, voluntarilyInterested: driver.filter(r => r.answers.voluntaryInterest === "yes").length, wouldContinue: driver.filter(r => r.answers.continueDisplay === "yes").length, needsDisplayImprovement: driver.filter(r => r.answers.displayPracticality === "needs_improvement").length },
  };
}
