/** Merchant tools only. This module must never be imported by organic discovery. */
export const merchantPlans = [
  { id: "community", name: "Community", monthlyUsd: 0, features: ["Free qualified profile", "Founder story", "Organic discovery eligibility", "Basic discovery summary"] },
  { id: "growth", name: "Growth", monthlyUsd: 49, features: ["Detailed analytics", "Referral and inquiry tracking", "Monthly performance reports", "Profile management"] },
  { id: "growth_pro", name: "Growth Pro", monthlyUsd: 99, features: ["Advanced insights", "Customer engagement tools", "Storytelling assistance", "Campaign management"] },
] as const;
export type MerchantPlan = typeof merchantPlans[number]["id"];
export type MerchantGrant = { businessId: string; plan: MerchantPlan; startsAt: number; endsAt: number; active: boolean };
/** Only a server-verified grant for the authenticated account may enable paid tools.
 * Preview reports remain free; live paid tools are disabled until release approval.
 */
export function merchantEntitlements(businessId: string, grant: MerchantGrant | null, now: number, paidToolsEnabled = false) {
  const active = paidToolsEnabled === true && !!grant && grant.active === true &&
    !!businessId && grant.businessId === businessId && Number.isFinite(now) &&
    Number.isFinite(grant.startsAt) && Number.isFinite(grant.endsAt) &&
    grant.startsAt <= now && now < grant.endsAt;
  const plan: MerchantPlan = active && (grant.plan === "growth" || grant.plan === "growth_pro") ? grant.plan : "community";
  return { plan, basicSummary: true, detailedAnalytics: plan !== "community", growthTools: plan === "growth_pro" };
}
