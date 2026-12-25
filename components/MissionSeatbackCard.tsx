import type {SeatbackQr} from "@/lib/rlgMissionCard";
import {missionCardCopy} from "@/lib/rlgMissionCard";

/** No token, identity, URL, third-party image or network request is needed to render the card. */
export default function MissionSeatbackCard({qr=null}:{qr?:SeatbackQr|null}){
 return <article id="mission-seatback-card" className="rlg-seatback-card mx-auto w-full max-w-[480px] overflow-hidden rounded-[1.5rem] border border-emerald-900/20 bg-[#f9f6ed] p-5 text-[#143b31] shadow-sm sm:p-7" style={{fontFamily:"Arial, sans-serif"}}>
  <div className="flex items-center justify-between gap-2 border-b border-emerald-900/25 pb-3">
   <p className="text-[12px] font-black uppercase tracking-[0.17em]">Rider Local Guide</p>
   <p className="text-right text-[10px] font-bold uppercase tracking-wider">South Florida<br/>Founding pilot</p>
  </div>
  <div className="rlg-card-story mt-4">
   <h2 className="text-[clamp(1.75rem,5vw,2.35rem)] font-black leading-[1.07] tracking-tight">{missionCardCopy.headline}</h2>
   <p className="mt-3 text-[13px] font-medium leading-relaxed">{missionCardCopy.story}</p>
   <p className="mt-2 text-[13px] font-bold leading-relaxed">{missionCardCopy.mission}</p>
   <p className="mt-2 text-[12px] italic leading-relaxed">{missionCardCopy.pledge}</p>
  </div>
  <div className="rlg-card-scan mt-4 border-y border-emerald-900/25 py-3 text-center">
   <p className="text-xs font-black uppercase tracking-wider">Scan to explore</p>
   <div className="rlg-card-qr mx-auto mt-2 aspect-square w-[43%] min-w-[135px] max-w-[190px] border border-slate-300 bg-white">
    {qr?<svg role="img" aria-label="Assigned QA placement QR code" className="block h-full w-full" viewBox={"0 0 "+qr.size+" "+qr.size} shapeRendering="crispEdges" xmlns="http://www.w3.org/2000/svg">
      <rect width={qr.size} height={qr.size} fill="#fff"/><path d={qr.path} fill="#000"/>
     </svg>:<div className="flex h-full flex-col items-center justify-center gap-1 border-2 border-dashed border-slate-400 px-2 text-center text-xs font-bold text-slate-600"><span>Assigned QR</span><span className="text-[10px] font-normal">Design preview<br/>Not scannable</span></div>}
   </div>
   <p className="mt-2 text-[11px] font-bold">{missionCardCopy.access}</p>
  </div>
  <p className="rlg-card-action mt-3 text-center text-lg font-black leading-tight">{missionCardCopy.action}</p>
  <p className="rlg-card-impact mt-2 text-center text-[12px]">Your next discovery could make a difference in an entrepreneur&apos;s journey.</p>
  <p className="rlg-card-warning mt-3 rounded border border-amber-800/40 bg-amber-50 px-2 py-1 text-center text-[10px] font-black uppercase tracking-wide text-amber-950">{qr?"QA only · Not for public distribution":"Design preview · QR not assigned"}</p>
 </article>;
}
