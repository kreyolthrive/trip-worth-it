import {describe,it,expect} from "vitest";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import MissionSeatbackCard from "../components/MissionSeatbackCard";
import {seatbackQr} from "./rlgMissionCard";
describe("seatback template rendering",()=>{
 it("design-only card has no QR artwork or active URL",()=>{
  const html=renderToStaticMarkup(createElement(MissionSeatbackCard));
  expect(html).toContain("Design preview");expect(html).toContain("Not scannable");expect(html).not.toContain("<svg");expect(html).not.toContain("/p/");
 });
 it("shows a QA warning and locally encoded SVG without disclosing raw URL in card markup",()=>{
  const origin="https://qa.example.test",url=origin+"/p/"+"x".repeat(43);
  const qr=seatbackQr(url,origin);expect(qr).not.toBeNull();
  const html=renderToStaticMarkup(createElement(MissionSeatbackCard,{qr}));
  expect(html).toContain("QA only · Not for public distribution");expect(html).toContain("<svg");expect(html).not.toContain(url);expect(html).not.toContain("<img");
 });
});
