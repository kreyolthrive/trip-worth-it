import { describe, expect, it } from "vitest";
import { completeCount, merchantImpactCsv, rolling30Days, selectMerchantWindowRows, summarizeMerchantImpact } from "./rlgMerchantImpact";
const window = rolling30Days(new Date("2026-12-25T12:00:00Z"));
const row = {business_slug:"the-compere-touch",created_at:"2026-12-24T12:00:00Z",novelty:"new",intent:null};
describe("merchant impact reporting",()=>{
  it("uses exactly 30 rolling UTC days",()=>expect(window).toEqual({start:"2026-11-25T12:00:00.000Z",end:"2026-12-25T12:00:00.000Z"}));
  it("keeps each question denominator separate",()=>{
    const result=summarizeMerchantImpact("the-compere-touch",window,[row,{...row,novelty:null,intent:"yes"},{...row,novelty:"known_learned",intent:"maybe"}]);
    expect(result).toMatchObject({responses:3,noveltyAnswered:2,newDiscoveries:1,knownLearned:1,intentAnswered:2,intentYes:1,intentMaybe:1});
  });
  it("keeps empty responses distinct",()=>expect(summarizeMerchantImpact("the-compere-touch",window,[])).toMatchObject({responses:0,noveltyAnswered:0,intentAnswered:0}));
  it.each([{...row,business_slug:"other"}, {...row,created_at:window.end}, {...row,created_at:"invalid"}, {...row,created_at:"2026-11-24T12:00:00Z"}, {...row,novelty:"invalid"}, {...row,novelty:null}, {...row,receipt:"private"}])("rejects invalid or cross-business evidence %#",bad=>expect(()=>summarizeMerchantImpact("the-compere-touch",window,[bad])).toThrow());
  it("selects the exact half-open 30-day range from the complete run",()=>{
    const start={...row,created_at:window.start};
    const end={...row,created_at:window.end};
    const older={...row,created_at:"2026-11-24T12:00:00Z"};
    expect(selectMerchantWindowRows("the-compere-touch",window,[older,start,row,end])).toEqual([start,row]);
  });
  it("rejects invalid or cross-business rows even outside the reporting window",()=>{
    expect(()=>selectMerchantWindowRows("the-compere-touch",window,[{...row,business_slug:"other",created_at:"2026-11-24T12:00:00Z"}])).toThrow();
    expect(()=>selectMerchantWindowRows("the-compere-touch",window,[{...row,novelty:"invalid",created_at:"2026-11-24T12:00:00Z"}])).toThrow();
  });
  it("rejects incomplete result sets",()=>{
    expect(completeCount("*/0",0)).toBe(true);
    expect(completeCount("0-2/3",3)).toBe(true);
    for (const header of [null,"0-2/10","0-2/*","1-3/3"]) expect(completeCount(header,3)).toBe(false);
    expect(completeCount("0-1000/1001",1001)).toBe(false);
  });
  it("marks CSV QA only and unavailable metrics explicitly",()=>{
    const csv=merchantImpactCsv(summarizeMerchantImpact("the-compere-touch",window,[row]));
    expect(csv).toContain("QA ONLY"); expect(csv).toContain('"new_discovery","1","1"');
    expect(csv).toContain('"visit_or_contact_yes","0","0"');
    expect(csv).toContain('"Merchant-confirmed referrals","Not collected in this report"');
    expect(csv).not.toContain("receipt");
  });
});
