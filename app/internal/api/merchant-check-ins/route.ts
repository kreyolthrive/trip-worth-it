import {readMerchantWeeklyEvidence} from "@/lib/rlgMerchantCheckinServer";
import {merchantWeeklyCsv} from "@/lib/rlgMerchantCheckin";
import {merchantSlugPattern} from "@/lib/rlgMerchantImpact";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"};
export async function GET(request:Request){
  const values=new URL(request.url).searchParams.getAll("business");
  if(values.length!==1||!merchantSlugPattern.test(values[0]))return new Response("Invalid business",{status:400,headers});
  try{
    const evidence=await readMerchantWeeklyEvidence(values[0]);
    if(!evidence)return new Response("QA weekly report unavailable",{status:404,headers});
    return new Response(merchantWeeklyCsv(values[0],evidence.window,evidence.summary),{headers:{...headers,"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="rlg-qa-merchant-weekly-'+values[0]+'.csv"'}});
  }catch{return new Response("Complete QA weekly report unavailable",{status:503,headers});}
}
