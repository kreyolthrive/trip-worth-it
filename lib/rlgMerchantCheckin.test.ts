import {describe,it,expect} from "vitest";
import {parseMerchantAnswers,completedMerchantWeek,summarizeWeeklyMerchantEvidence,merchantWeeklyCsv} from "./rlgMerchantCheckin";
const answers={mentions:3,visits:2,inquiries:null,satisfaction:4,continueIntent:"yes",subscribeIntent:"maybe"};
const window={start:"2026-11-25T12:00:00.000Z",end:"2026-12-25T12:00:00.000Z"};
const row={...answers,businessSlug:"test-merchant",weekStart:"2026-12-14"};
describe("merchant weekly evidence",()=>{
 it("distinguishes missing counts from zero",()=>{expect(parseMerchantAnswers({...answers,mentions:0})?.mentions).toBe(0);expect(parseMerchantAnswers(answers)?.inquiries).toBeNull();});
 it.each([-1,0.5,10001,"3",NaN])("rejects invalid count %s",mentions=>expect(parseMerchantAnswers({...answers,mentions})).toBeNull());
 it("rejects unexpected fields, invalid survey and empty responses",()=>{for(const input of [{...answers,businessSlug:"forged"},{...answers,satisfaction:0},{...answers,subscribeIntent:"paid"},{mentions:null,visits:null,inquiries:null,satisfaction:null,continueIntent:null,subscribeIntent:null}])expect(parseMerchantAnswers(input)).toBeNull();});
 it("accepts only recent completed UTC Mondays",()=>{const now=new Date(window.end);expect(completedMerchantWeek("2026-12-14",now)).toBe(true);for(const day of ["2026-12-21","2026-12-15","2026-11-16","2026-02-30"])expect(completedMerchantWeek(day,now)).toBe(false);});
 it("separates overlapping evidence and answered-week denominators",()=>{const s=summarizeWeeklyMerchantEvidence("test-merchant",window,[row]);expect(s.mentions).toEqual({total:3,answeredWeeks:1});expect(s.visits).toEqual({total:2,answeredWeeks:1});expect(s.inquiries).toEqual({total:0,answeredWeeks:0});expect(s.satisfaction.total).toBe(4);expect(s.subscribeIntent.maybe).toBe(1);expect(s.eligibleWeeks).toBe(3);});
 it("excludes partially covered boundary weeks",()=>expect(summarizeWeeklyMerchantEvidence("test-merchant",window,[{...row,weekStart:"2026-11-23"},{...row,weekStart:"2026-12-21"}]).weeks).toBe(0));
 it("fails closed on duplicates or foreign business",()=>{expect(()=>summarizeWeeklyMerchantEvidence("test-merchant",window,[row,row])).toThrow();expect(()=>summarizeWeeklyMerchantEvidence("test-merchant",window,[{...row,businessSlug:"different"}])).toThrow();});
 it("CSV labels QA and unknown values without implying billing consent",()=>{const csv=merchantWeeklyCsv("test-merchant",window,summarizeWeeklyMerchantEvidence("test-merchant",window,[row]));expect(csv).toContain('"inquiries","No answers","0"');expect(csv).toContain('"mentions","3","1"');expect(csv).toContain("not consent to billing");});
});
