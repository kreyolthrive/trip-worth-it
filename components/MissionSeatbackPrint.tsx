"use client";
import MissionSeatbackCard from "./MissionSeatbackCard";
import type {SeatbackQr} from "@/lib/rlgMissionCard";

export default function MissionSeatbackPrint({qr}:{qr:SeatbackQr}){
 return <div className="mt-5">
  <MissionSeatbackCard qr={qr}/>
  <button type="button" className="mt-4 rounded-xl bg-emerald-950 px-5 py-3 text-sm font-bold text-white" onClick={()=>window.print()}>Print QA seatback card</button>
  <p className="mt-2 text-xs text-slate-600">Choose 5 × 7 inch portrait, actual size (100%), no browser headers or footers. Test scan before approving any physical display. QA cards are not authorized for public distribution.</p>
  <style>{`
  @media print {
    @page { size: 5in 7in; margin: 0.15in; }
    body:has(#mission-seatback-card) { margin:0 !important; padding:0 !important; background:white !important; }
    body:has(#mission-seatback-card) *:not(:has(#mission-seatback-card)):not(#mission-seatback-card):not(#mission-seatback-card *) {display:none !important;}
    body:has(#mission-seatback-card) *:has(#mission-seatback-card) { display:block !important; width:auto !important; max-width:none !important; min-height:0 !important; margin:0 !important; padding:0 !important; border:0 !important; background:white !important; }
    #mission-seatback-card { box-sizing:border-box; width:4.7in !important; max-width:4.7in !important; margin:0 auto !important; padding:0.15in !important; border-radius:0 !important; box-shadow:none !important; break-inside:avoid; print-color-adjust:exact; -webkit-print-color-adjust:exact; }
    #mission-seatback-card h2 { font-size:24pt !important; line-height:1.08 !important; }
    #mission-seatback-card .rlg-card-story {margin-top:0.12in !important;}
    #mission-seatback-card .rlg-card-story p {font-size:10.5pt !important;line-height:1.25 !important;margin-top:0.08in !important;}
    #mission-seatback-card .rlg-card-scan {margin-top:0.12in !important;padding:0.09in 0 !important;}
    #mission-seatback-card .rlg-card-qr {width:1.65in !important;min-width:1.65in !important;max-width:1.65in !important;}
    #mission-seatback-card .rlg-card-action {font-size:14pt !important;margin-top:0.10in !important;}
    #mission-seatback-card .rlg-card-impact {font-size:10pt !important;line-height:1.2 !important;margin-top:0.06in !important;}
    #mission-seatback-card .rlg-card-warning {font-size:8pt !important;margin-top:0.10in !important;}
    #mission-seatback-card svg { width:100% !important; height:100% !important; }
  }`}</style>
 </div>;
}
