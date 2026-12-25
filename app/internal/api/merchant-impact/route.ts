import { logMerchantImpactFailure, readMerchantImpact } from "@/lib/rlgMerchantImpactServer";
import { merchantImpactCsv, merchantSlugPattern } from "@/lib/rlgMerchantImpact";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = {"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
// Existing /internal/:path* proxy protects this operator-only export.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const slugs = params.getAll("business");
  if (slugs.length !== 1 || !merchantSlugPattern.test(slugs[0])) return new Response("Invalid business", {status:400,headers});
  try {
    const evidence = await readMerchantImpact(slugs[0]);
    if (!evidence) return new Response("QA report unavailable", {status:404,headers});
    return new Response(merchantImpactCsv(evidence.report), {headers:{...headers,
      "Content-Type":"text/csv; charset=utf-8",
      "Content-Disposition":'attachment; filename="rlg-qa-impact-'+slugs[0]+'.csv"'}});
  } catch (error) { logMerchantImpactFailure("merchant-export",error); return new Response("Complete QA report unavailable", {status:503,headers}); }
}
