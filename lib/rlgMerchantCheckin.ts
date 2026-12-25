import { merchantSlugPattern, merchantImpactLimit, type ReportWindow } from "./rlgMerchantImpact";

export const merchantCountFields = ["mentions","visits","inquiries"] as const;
export const merchantSurveyFields = ["satisfaction","continueIntent","subscribeIntent"] as const;
const intentFields = ["yes","maybe","no"] as const;
export type MerchantIntent = typeof intentFields[number];
export type MerchantAnswers = {
  mentions: number | null; visits: number | null; inquiries: number | null;
  satisfaction: number | null; continueIntent: MerchantIntent | null; subscribeIntent: MerchantIntent | null;
};
export const merchantCheckinDisclosure = "Merchant-reported counts may overlap and are not independently verified customer visits, sales, revenue, or driver rewards. Subscription interest is not consent to billing.";
const fields = [...merchantCountFields,...merchantSurveyFields];
export function parseMerchantAnswers(raw: unknown): MerchantAnswers | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const value = raw as Record<string,unknown>;
  if (Object.keys(value).length !== fields.length || Object.keys(value).some(key=>!fields.includes(key as typeof fields[number]))) return null;
  if (merchantCountFields.some(key=>value[key]!==null && (!Number.isSafeInteger(value[key]) || Number(value[key])<0 || Number(value[key])>10000))) return null;
  if (value.satisfaction!==null && (!Number.isSafeInteger(value.satisfaction)||Number(value.satisfaction)<1||Number(value.satisfaction)>5)) return null;
  if (["continueIntent","subscribeIntent"].some(key=>value[key]!==null && !intentFields.includes(value[key] as MerchantIntent))) return null;
  if (fields.every(key=>value[key]===null)) return null;
  return value as MerchantAnswers;
}
export function completedMerchantWeek(start: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start)) return false;
  const date = new Date(start+"T00:00:00.000Z");
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0,10)!==start || date.getUTCDay()!==1) return false;
  const end = date.getTime()+7*86400000;
  return end<=now.getTime() && end>=now.getTime()-30*86400000;
}
export type WeeklyEvidence = MerchantAnswers & {businessSlug:string; weekStart:string};
type CountMetric = {total:number; answeredWeeks:number};
type IntentMetric = {yes:number; maybe:number; no:number; answeredWeeks:number};
export type MerchantWeeklySummary = {weeks:number; eligibleWeeks:number; mentions:CountMetric; visits:CountMetric; inquiries:CountMetric;
  satisfaction:{total:number; answeredWeeks:number}; continueIntent:IntentMetric; subscribeIntent:IntentMetric};
export function summarizeWeeklyMerchantEvidence(slug:string, window:ReportWindow, rows:unknown):MerchantWeeklySummary {
  const start=Date.parse(window.start),end=Date.parse(window.end);
  if (!merchantSlugPattern.test(slug)||end-start!==30*86400000||!Array.isArray(rows)||rows.length>merchantImpactLimit) throw Error("Invalid merchant weekly evidence");
  const counts=()=>({total:0,answeredWeeks:0}), intent=()=>({yes:0,maybe:0,no:0,answeredWeeks:0});
  const first=new Date(start);first.setUTCHours(0,0,0,0);
  while(first.getTime()<start || first.getUTCDay()!==1) first.setUTCDate(first.getUTCDate()+1);
  const eligibleWeeks=Math.max(0,Math.floor((end-first.getTime())/(7*86400000)));
  const result:MerchantWeeklySummary={weeks:0,eligibleWeeks,mentions:counts(),visits:counts(),inquiries:counts(),satisfaction:counts(),continueIntent:intent(),subscribeIntent:intent()};
  const seen=new Set<string>();
  for(const raw of rows) {
    if(!raw||typeof raw!=="object"||Array.isArray(raw)) throw Error("Invalid merchant weekly evidence");
    const {businessSlug,weekStart,...answer}=raw as Record<string,unknown>;
    const valid=parseMerchantAnswers(answer);
    if(businessSlug!==slug||typeof weekStart!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)||!valid||seen.has(weekStart)) throw Error("Invalid merchant weekly evidence");
    const week=new Date(weekStart+"T00:00:00.000Z");
    if(!Number.isFinite(week.getTime())||week.toISOString().slice(0,10)!==weekStart||week.getUTCDay()!==1) throw Error("Invalid merchant weekly evidence");
    seen.add(weekStart);
    // Do not prorate boundary weeks or add overlapping merchant metrics.
    if(week.getTime()<start||week.getTime()+7*86400000>end) continue;
    result.weeks++;
    for(const key of [...merchantCountFields,"satisfaction"] as const) {
      const value=valid[key]; if(value!==null){result[key].total+=value;result[key].answeredWeeks++;}
    }
    for(const key of ["continueIntent","subscribeIntent"] as const) {
      const value=valid[key]; if(value!==null){result[key][value]++;result[key].answeredWeeks++;}
    }
  }
  return result;
}
export function merchantWeeklyCsv(slug:string,window:ReportWindow,s:MerchantWeeklySummary):string {
  const rows:(string|number)[][]=[["Rider Local Guide","Merchant weekly self-report — QA ONLY"],["business_slug",slug],["window_start_utc",window.start],["window_end_utc_exclusive",window.end],["evidence",merchantCheckinDisclosure],
    ["eligible_complete_weeks",s.eligibleWeeks],["submitted_weeks",s.weeks],["metric","value","answered_weeks"],
    ...merchantCountFields.map(k=>[k,s[k].answeredWeeks?s[k].total:"No answers",s[k].answeredWeeks]),
    ["satisfaction_average_1_to_5",s.satisfaction.answeredWeeks?(s.satisfaction.total/s.satisfaction.answeredWeeks).toFixed(1):"No answers",s.satisfaction.answeredWeeks],
    ...(["continueIntent","subscribeIntent"] as const).flatMap(k=>intentFields.map(v=>[k+"_"+v,s[k].answeredWeeks?s[k][v]:"No answers",s[k].answeredWeeks]))];
  return rows.map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(",")).join("\r\n")+"\r\n";
}
