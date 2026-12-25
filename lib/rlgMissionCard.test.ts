import {describe,expect,it} from "vitest";
import jsQR from "jsqr";
import {seatbackQr,quietZone,missionCardCopy} from "./rlgMissionCard";

const origin="https://synthetic-rlg-preview-wagner-desirs-projects.vercel.app";
const token=("Ab_cd-Ef0123456789ghIJKlmnopQRSTUvwxYZabcdef"+"xyz").slice(0,43);
const url=origin+"/p/"+token;
describe("mission-driven placement card",()=>{
 it("retains the story, mission and non-paid visibility pledge",()=>{
  expect(missionCardCopy.headline).toBe("Great businesses deserve to be discovered.");
  expect(missionCardCopy.story).toContain("marketing budget");
  expect(missionCardCopy.mission).toContain("independent businesses");
  expect(missionCardCopy.pledge).toContain("Quality should matter more");
  expect(missionCardCopy.action).toBe("Discover local. Support independent.");
 });
 it.each([url,origin+"/p/"+"X".repeat(43),"https://example.test/p/"+"k".repeat(43)])("independently decodes the exact assigned URL, including the four-module quiet zone: %s",value=>{
  const qr=seatbackQr(value,new URL(value).origin);
  expect(qr).not.toBeNull();
  if(!qr)throw Error("missing QR");
  const scale=8, side=qr.size*scale, pixels=new Uint8ClampedArray(side*side*4).fill(255);
  const runs=[...qr.path.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)];
  expect(runs.map(run=>run[0]).join("")).toBe(qr.path);
  for(const [,x,y,len,back] of runs){
   const col=Number(x),row=Number(y),width=Number(len);
   expect(len).toBe(back);expect(col).toBeGreaterThanOrEqual(quietZone);expect(row).toBeGreaterThanOrEqual(quietZone);
   expect(col+width).toBeLessThanOrEqual(qr.size-quietZone);expect(row).toBeLessThan(qr.size-quietZone);
   for(let py=row*scale;py<(row+1)*scale;py++)for(let px=col*scale;px<(col+width)*scale;px++){
    const i=(py*side+px)*4;pixels[i]=pixels[i+1]=pixels[i+2]=0;
   }
  }
  expect(jsQR(pixels,side,side,{inversionAttempts:"dontInvert"})?.data).toBe(value);
 });
 it.each([["https://evil.test/p/"+"Z".repeat(43),origin],["http://synthetic.example/p/"+"Z".repeat(43),"http://synthetic.example"],[origin+"/discover",origin],[origin+"/p/short",origin],[origin+"/p/"+"Z".repeat(43)+"?driver=someone",origin],[origin+"/p/"+"Z".repeat(43)+"#fragment",origin],["https://user@"+new URL(origin).hostname+"/p/"+"Z".repeat(43),origin],["javascript:alert(1)",origin]])("refuses invalid or unassigned destinations", (value,expected)=>expect(seatbackQr(value,expected)).toBeNull());
});
