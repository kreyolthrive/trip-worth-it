import "server-only";
import { discoveryFeedbackConfig } from "./rlgDiscoveryFeedbackServer";
import { completeCount, merchantImpactLimit, merchantSlugPattern, rolling30Days, selectMerchantWindowRows, summarizeMerchantImpact } from "./rlgMerchantImpact";

type Config = NonNullable<ReturnType<typeof discoveryFeedbackConfig>>;
type Merchant = { slug: string; business_name: string };
type ImpactStage = "merchant-list" | "merchant-report" | "merchant-export";
type ImpactReadCode = "approval-http" | "feedback-http" | "approval-incomplete" | "feedback-incomplete" | "invalid-merchant" | "invalid-feedback" | "approval-transport" | "feedback-transport";
class ImpactReadError extends Error {
  readonly code: ImpactReadCode;
  constructor(code: ImpactReadCode, message: string) { super(message); this.code = code; }
}
// Only bounded stage names are logged: no URLs, response bodies, slugs, keys or run IDs.
export function logMerchantImpactFailure(stage: ImpactStage, error: unknown) {
  if (!discoveryFeedbackConfig()) return;
  console.warn("[rlg:merchant-impact:local-qa]", stage, error instanceof ImpactReadError ? error.code : "unclassified");
}
async function readRows(config: Config, table: "rlg_public_verified_businesses" | "rlg_discovery_feedback_qa", filters: URLSearchParams): Promise<unknown[]> {
  filters.set("limit", String(merchantImpactLimit));
  const source = table === "rlg_public_verified_businesses" ? "approval" : "feedback";
  let response: Response;
  let rows: unknown;
  try {
    response = await fetch(config.url + "/" + table + "?" + filters, {
      headers:{apikey:config.key,Authorization:"Bearer "+config.key,Prefer:"count=exact"},
      cache:"no-store", redirect:"error", signal:AbortSignal.timeout(3500),
    });
    if (!response.ok) throw new ImpactReadError(source+"-http" as ImpactReadCode, "Impact evidence unavailable");
    rows = await response.json();
  } catch (error) {
    if (error instanceof ImpactReadError) throw error;
    throw new ImpactReadError(source+"-transport" as ImpactReadCode, "Impact evidence unavailable");
  }
  if (!Array.isArray(rows) || !completeCount(response.headers.get("content-range"), rows.length))
    throw new ImpactReadError(source+"-incomplete" as ImpactReadCode, "Incomplete impact evidence");
  return rows;
}

export async function approvedImpactMerchants(): Promise<Merchant[] | null> {
  const config = discoveryFeedbackConfig();
  if (!config) return null;
  const rows = await readRows(config,"rlg_public_verified_businesses",new URLSearchParams({select:"slug,business_name", order:"slug.asc"}));
  const seen = new Set<string>();
  return rows.map(row=>{
    if (!row || typeof row !== "object" || !("slug" in row) || !("business_name" in row) ||
      typeof row.slug !== "string" || !merchantSlugPattern.test(row.slug) || seen.has(row.slug) ||
      typeof row.business_name !== "string" || !row.business_name.trim() || row.business_name.length > 200) throw new ImpactReadError("invalid-merchant","Invalid merchant evidence");
    seen.add(row.slug);
    return {slug:row.slug,business_name:row.business_name};
  });
}

export async function readMerchantImpact(slug: string, now?: Date) {
  const config = discoveryFeedbackConfig();
  if (!config || !merchantSlugPattern.test(slug)) return null;
  const merchants = await approvedImpactMerchants();
  const merchant = merchants?.find(value=>value.slug===slug);
  if (!merchant) return null;
  const window = rolling30Days(now ?? new Date());
  const query = new URLSearchParams({select:"business_slug,novelty,intent,created_at",test_run_id:"eq."+config.runId,
    business_slug:"eq."+slug,order:"created_at.asc"});
  // Read the complete bounded business/run set; apply the exact time window locally.
  // This avoids repeated query-time date filters and sorting by an unselected receipt.
  const rows = await readRows(config,"rlg_discovery_feedback_qa",query);
  // Recheck approval after fetching; a withdrawn listing must not produce an export.
  const latest = await approvedImpactMerchants();
  if (!latest?.some(value=>value.slug===slug)) return null;
  try {
    const eligible = selectMerchantWindowRows(slug,window,rows);
    return {merchant,report:summarizeMerchantImpact(slug,window,eligible)};
  } catch { throw new ImpactReadError("invalid-feedback","Invalid impact evidence"); }
}
