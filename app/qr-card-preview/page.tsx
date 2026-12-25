import type {Metadata} from "next";
import MissionSeatbackCard from "@/components/MissionSeatbackCard";
export const metadata:Metadata={title:"Mission-driven QR card preview | Rider Local Guide",robots:{index:false,follow:false}};
export default function QrCardPreviewPage(){
 return <main className="min-h-screen bg-slate-100 px-4 py-8 text-slate-950">
  <div className="mx-auto max-w-xl">
   <a href="/discover" className="text-sm font-bold text-emerald-900 underline">Back to discovery</a>
   <h1 className="mt-5 text-2xl font-black">Seatback card preview</h1>
   <p className="mb-5 mt-2 text-sm text-slate-600">Portrait 5 × 7 inch concept. The QR is assigned only by the authorized placement workflow. This preview contains no active code.</p>
   <MissionSeatbackCard/>
  </div>
 </main>;
}
