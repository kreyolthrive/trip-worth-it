import "server-only";
import { feedbackConfig } from "./rlgFeedbackAuthority";
import { IMPACT_FIELDS, IMPACT_ROW_LIMIT, parseQaImpactRows, type ImpactRow } from "./rlgPilotImpact";

export type ImpactSnapshot = {state:"disabled"} | {state:"unavailable"} | {state:"ready"; rows:ImpactRow[]; runId:string};

/** Read-only, bounded snapshot. Never query a hosted database or follow redirects. */
export async function loadQaPilotImpact(env:NodeJS.ProcessEnv=process.env, request:typeof fetch=fetch):Promise<ImpactSnapshot> {
  const config = feedbackConfig(env);
  if (!config) return {state:"disabled"};
  try {
    const query = new URLSearchParams({
      select:IMPACT_FIELDS, test_run_id:"eq."+config.runId,
      order:"scope.asc,business_slug.asc", limit:String(IMPACT_ROW_LIMIT)
    });
    const response = await request(config.url+"/rlg_pilot_impact_qa?"+query.toString(), {
      method:"GET", headers:{apikey:config.key,Authorization:"Bearer "+config.key,Prefer:"count=exact"},
      redirect:"error", cache:"no-store", signal:AbortSignal.timeout(4000)
    });
    if (!response.ok) return {state:"unavailable"};
    const rows = parseQaImpactRows(await response.json(), config.runId, response.headers.get("content-range"));
    return {state:"ready",rows,runId:config.runId};
  } catch { return {state:"unavailable"}; }
}
