import { intentAnswers, noveltyAnswers } from "./rlgDiscoveryFeedback";

export const merchantSlugPattern = /^[a-z0-9][a-z0-9-]{0,99}$/;
export const merchantImpactLimit = 1000;
export const merchantImpactDisclosure = "Synthetic disposable QA survey submissions only; not unique passengers, verified visits, purchases, revenue, or driver rewards.";
export type ReportWindow = { start: string; end: string };
export function rolling30Days(now = new Date()): ReportWindow {
  return { start: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString(), end: now.toISOString() };
}

export type MerchantImpact = {
  businessSlug: string; window: ReportWindow; responses: number;
  noveltyAnswered: number; newDiscoveries: number; knownLearned: number; notThisTime: number;
  intentAnswered: number; intentYes: number; intentMaybe: number; intentNo: number;
};

// Only a complete response to an exact count query may become report evidence.
export function completeCount(contentRange: string | null, length: number): boolean {
  if (!Number.isSafeInteger(length) || length < 0 || length > merchantImpactLimit) return false;
  return length === 0 ? contentRange === "*/0" : contentRange === `0-${length - 1}/${length}`;
}

type ImpactRow = {business_slug: string; created_at: string; novelty: typeof noveltyAnswers[number] | null; intent: typeof intentAnswers[number] | null};
function validateImpactRow(row: unknown, businessSlug: string): ImpactRow {
  if (!row || typeof row !== "object" || Array.isArray(row)) throw Error("Invalid impact evidence");
  const value = row as Record<string, unknown>;
  if (Object.keys(value).some(key => !["business_slug","novelty","intent","created_at"].includes(key)) ||
      value.business_slug !== businessSlug || typeof value.created_at !== "string" ||
      !Number.isFinite(Date.parse(value.created_at)) ||
      (value.novelty !== null && !noveltyAnswers.includes(value.novelty as typeof noveltyAnswers[number])) ||
      (value.intent !== null && !intentAnswers.includes(value.intent as typeof intentAnswers[number])) ||
      (value.novelty === null && value.intent === null)) throw Error("Invalid impact evidence");
  return value as ImpactRow;
}

// The caller must first establish the exact count for the complete, run-scoped business set.
// Validate every row before filtering; a malformed or cross-business row is never silently dropped.
export function selectMerchantWindowRows(businessSlug: string, window: ReportWindow, rows: unknown): ImpactRow[] {
  if (!merchantSlugPattern.test(businessSlug) || !Array.isArray(rows) || rows.length > merchantImpactLimit ||
      Date.parse(window.end) - Date.parse(window.start) !== 30 * 86400000) throw Error("Invalid impact evidence");
  return rows.map(row=>validateImpactRow(row,businessSlug)).filter(row=>{
    const time = Date.parse(row.created_at);
    return time >= Date.parse(window.start) && time < Date.parse(window.end);
  });
}

export function summarizeMerchantImpact(businessSlug: string, window: ReportWindow, rows: unknown): MerchantImpact {
  if (!merchantSlugPattern.test(businessSlug) || !Array.isArray(rows) || rows.length > merchantImpactLimit ||
      new Date(window.end).getTime() - new Date(window.start).getTime() !== 30 * 86400000) throw Error("Invalid impact evidence");
  const result: MerchantImpact = {businessSlug, window, responses:rows.length, noveltyAnswered:0, newDiscoveries:0,
    knownLearned:0, notThisTime:0, intentAnswered:0, intentYes:0, intentMaybe:0, intentNo:0};
  for (const raw of rows) {
    const row = validateImpactRow(raw,businessSlug);
    if (Date.parse(row.created_at) < Date.parse(window.start) || Date.parse(row.created_at) >= Date.parse(window.end)) throw Error("Invalid impact evidence");
    if (row.novelty !== null) result.noveltyAnswered++;
    if (row.novelty === "new") result.newDiscoveries++;
    if (row.novelty === "known_learned") result.knownLearned++;
    if (row.novelty === "not_this_time") result.notThisTime++;
    if (row.intent !== null) result.intentAnswered++;
    if (row.intent === "yes") result.intentYes++;
    if (row.intent === "maybe") result.intentMaybe++;
    if (row.intent === "no") result.intentNo++;
  }
  return result;
}

export const pendingImpactMetrics = [
  "Driver weekly feedback", "Merchant-confirmed referrals", "Merchant satisfaction",
  "Verified visits and purchases", "Revenue and driver rewards"
] as const;

// No merchant-supplied strings or personal identifiers in CSV; missing evidence is explicit.
export function merchantImpactCsv(report: MerchantImpact): string {
  const cells: Array<Array<string | number>> = [
    ["Rider Local Guide","Merchant Discovery Impact — QA ONLY"],
    ["business_slug",report.businessSlug],["window_start_utc_inclusive",report.window.start],["window_end_utc_exclusive",report.window.end],
    ["evidence",merchantImpactDisclosure],[],["metric","count","answered_denominator"],
    ["passenger_submissions",report.responses,""],["new_discovery",report.newDiscoveries,report.noveltyAnswered],
    ["known_but_learned",report.knownLearned,report.noveltyAnswered],["not_this_time",report.notThisTime,report.noveltyAnswered],
    ["visit_or_contact_yes",report.intentYes,report.intentAnswered],["visit_or_contact_maybe",report.intentMaybe,report.intentAnswered],["visit_or_contact_no",report.intentNo,report.intentAnswered],
    ...pendingImpactMetrics.map(label=>[label,"Not collected in this report",""]),
  ];
  return cells.map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(",")).join("\r\n")+"\r\n";
}
