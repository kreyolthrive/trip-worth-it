import "server-only";
import { discoveryFeedbackConfig } from "./rlgDiscoveryFeedbackServer";
import { completeCount, merchantImpactLimit, merchantSlugPattern, rolling30Days, summarizeMerchantImpact } from "./rlgMerchantImpact";

type Config = NonNullable<ReturnType<typeof discoveryFeedbackConfig>>;
type Merchant = { slug: string; business_name: string };
async function readRows(config: Config, table: "rlg_public_verified_businesses" | "rlg_discovery_feedback_qa", filters: URLSearchParams): Promise<unknown[]> {
  filters.set("limit", String(merchantImpactLimit));
  const response = await fetch(config.url + "/" + table + "?" + filters, {
    headers:{apikey:config.key,Authorization:"Bearer "+config.key,Prefer:"count=exact"},
    cache:"no-store", redirect:"error", signal:AbortSignal.timeout(3500),
  });
  if (!response.ok) throw Error("Impact evidence unavailable");
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || !completeCount(response.headers.get("content-range"), rows.length)) throw Error("Incomplete impact evidence");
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
      typeof row.business_name !== "string" || !row.business_name.trim() || row.business_name.length > 200) throw Error("Invalid merchant evidence");
    seen.add(row.slug);
    return {slug:row.slug,business_name:row.business_name};
  });
}

export async function readMerchantImpact(slug: string, now = new Date()) {
  const config = discoveryFeedbackConfig();
  if (!config || !merchantSlugPattern.test(slug)) return null;
  const merchants = await approvedImpactMerchants();
  const merchant = merchants?.find(value=>value.slug===slug);
  if (!merchant) return null;
  const window = rolling30Days(now);
  const query = new URLSearchParams({select:"business_slug,novelty,intent,created_at",test_run_id:"eq."+config.runId,
    business_slug:"eq."+slug,order:"receipt.asc"});
  query.append("created_at","gte."+window.start);
  query.append("created_at","lt."+window.end);
  const rows = await readRows(config,"rlg_discovery_feedback_qa",query);
  // Recheck approval after fetching; a withdrawn listing must not produce an export.
  const latest = await approvedImpactMerchants();
  if (!latest?.some(value=>value.slug===slug)) return null;
  return {merchant,report:summarizeMerchantImpact(slug,window,rows)};
}
