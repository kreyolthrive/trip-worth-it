/** Counts of persisted QA observations, not unique people, ride completion or sales. */
export const IMPACT_COUNTS = [
  "responses", "new_discoveries", "known_learned", "already_knew", "not_this_time",
  "visit_yes", "visit_maybe", "visit_no", "very_useful", "would_return",
  "driver_interest", "driver_continue", "driver_improvement", "raw_scans", "outbound_clicks",
] as const;
type CountKey = typeof IMPACT_COUNTS[number];
export type ImpactCounts = Record<CountKey, number>;
export type ImpactRow = ImpactCounts & {
  test_run_id: string;
  scope: "guide" | "business" | "driver";
  business_slug: string | null;
};
const MAX_ROWS = 500;
export const IMPACT_ROW_LIMIT = MAX_ROWS + 1;
export const IMPACT_FIELDS = ["test_run_id", "scope", "business_slug", ...IMPACT_COUNTS].join(",");
const invalid = () => new Error("Incomplete or invalid QA impact snapshot");

/** Reject mixed runs, truncated results and response fields outside the safe projection. */
export function parseQaImpactRows(raw: unknown, runId: string, contentRange: string | null): ImpactRow[] {
  if (!Array.isArray(raw) || raw.length > MAX_ROWS || !runId) throw invalid();
  const expectedRange = raw.length ? `0-${raw.length - 1}/${raw.length}` : "*/0";
  if (contentRange !== expectedRange) throw invalid();
  const seen = new Set<string>();
  const allowed = new Set(IMPACT_FIELDS.split(","));
  const parsed=raw.map(value => {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid();
    const r = value as Record<string, unknown>;
    if (Object.keys(r).length !== allowed.size || Object.keys(r).some(k => !allowed.has(k))) throw invalid();
    if (r.test_run_id !== runId || typeof r.scope !== "string" || !["guide","business","driver"].includes(r.scope)) throw invalid();
    if (r.scope === "business" ? typeof r.business_slug !== "string" || !/^[a-z0-9][a-z0-9-]{0,99}$/.test(r.business_slug) : r.business_slug !== null) throw invalid();
    const key = JSON.stringify([r.scope,r.business_slug]);
    if (seen.has(key)) throw invalid();
    seen.add(key);
    const counts = {} as ImpactCounts;
    for (const k of IMPACT_COUNTS) {
      const n = r[k];
      if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) throw invalid();
      counts[k] = n;
    }
    const c = counts;
    const passenger = ["new_discoveries","known_learned","already_knew","not_this_time","visit_yes","visit_maybe","visit_no","very_useful","would_return"] as const;
    const driver = ["driver_interest","driver_continue","driver_improvement"] as const;
    if (r.scope === "driver") {
      if (passenger.some(k=>c[k]!==0) || c.raw_scans || c.outbound_clicks || driver.some(k=>c[k]>c.responses)) throw invalid();
    } else {
      if (driver.some(k=>c[k]!==0) || c.new_discoveries+c.known_learned+c.already_knew+c.not_this_time!==c.responses ||
        c.visit_yes+c.visit_maybe+c.visit_no!==c.responses || c.very_useful>c.responses || c.would_return>c.responses) throw invalid();
      if (r.scope === "guide" ? c.outbound_clicks!==0 : c.raw_scans!==0) throw invalid();
    }
    return {test_run_id:runId,scope:r.scope as ImpactRow["scope"],business_slug:r.business_slug as string|null,...counts};
  });
  for (const metric of IMPACT_COUNTS) {
    if (!Number.isSafeInteger(parsed.reduce((n,r)=>n+r[metric],0))) throw invalid();
  }
  return parsed;
}

export function totalImpact(rows: readonly ImpactRow[], scope: ImpactRow["scope"], metric: CountKey) {
  const result = rows.filter(r=>r.scope===scope).reduce((n,r)=>n+r[metric],0);
  if (!Number.isSafeInteger(result)) throw invalid();
  return result;
}
