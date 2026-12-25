"use client";

import MissionSeatbackPrint from "@/components/MissionSeatbackPrint";
import {seatbackQr,type SeatbackQr} from "@/lib/rlgMissionCard";
import { useEffect, useState, type FormEvent } from "react";

type Placement = {id:string;placement_code:string;campaign_code:string;status:string;created_at:string};
type Assignment = {id:string;placement_id:string;driver_id:string;status:string;valid_from:string;valid_until:string|null};
type Driver = {id:string;driver_slug:string;city:string|null;status:string};
type Inventory = {placements:Placement[];assignments:Assignment[];drivers:Driver[]};
type Action = "issue" | "revoke" | "replace";

export default function PlacementAdminPage() {
 const [inventory,setInventory] = useState<Inventory|null>(null);
 const [error,setError] = useState("");
 const [busy,setBusy] = useState(false);
 const [action,setAction] = useState<Action>("issue");
 const [driverId,setDriverId] = useState("");
 const [placementId,setPlacementId] = useState("");
 const [campaignCode,setCampaignCode] = useState("miami_qa");
 const [vehicleReference,setVehicleReference] = useState("");
 const [approvalReference,setApprovalReference] = useState("");
 const [issuedUrl,setIssuedUrl] = useState<string|null>(null);
 const [issuedQr,setIssuedQr] = useState<SeatbackQr|null>(null);
 async function load() {
  try {
   const res=await fetch("/internal/api/placements",{cache:"no-store"});
   if(!res.ok) throw Error("Preview placement inventory is unavailable");
   setInventory(await res.json() as Inventory);
  }catch(e){setError(e instanceof Error?e.message:"Inventory unavailable");}
 }
 useEffect(()=>{
  const controller=new AbortController();
  void fetch("/internal/api/placements",{cache:"no-store",signal:controller.signal})
   .then(async res=>{
    if(!res.ok) throw Error("Preview placement inventory is unavailable");
    return res.json() as Promise<Inventory>;
   })
   .then(data=>{if(!controller.signal.aborted)setInventory(data);})
   .catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Inventory unavailable");});
  return ()=>controller.abort();
 },[]);
 async function submit(event:FormEvent) {
  event.preventDefault();
  setError(""); setBusy(true); setIssuedUrl(null); setIssuedQr(null);
  try{
   const requestKey=crypto.randomUUID();
   const res=await fetch("/internal/api/placements",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action,requestKey,placementId,driverId,campaignCode,
      vehicleReference,approvalReference})
   });
   const data=await res.json() as {error?:string;qaUrl?:string};
   if(!res.ok)throw Error(data.error||"Operator action rejected");
   if(action==="issue" && data.qaUrl){
    setIssuedUrl(data.qaUrl);
    const qr=seatbackQr(data.qaUrl,window.location.origin);
    if(qr)setIssuedQr(qr);
    else setError("Card generation requires a valid same-origin HTTPS QA placement URL. Do not print this link.");
   }
   await load();
  }catch(e){setError(e instanceof Error?e.message:"Operation failed");}
  finally{setBusy(false);}
 }
 const active=inventory?.assignments.filter(a=>a.status==="active")||[];
 const selected=inventory?.placements.find(p=>p.id===placementId);
 return <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900"><div className="mx-auto max-w-5xl">
  <p className="text-xs font-bold uppercase tracking-wider text-cyan-800">Internal · Isolated QA preview only</p>
  <h1 className="mt-2 text-3xl font-black">Vehicle QR placements</h1>
  <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">Issue, revoke or reassign test QR placements. No real-world distribution, financial rewards, commissions, or production access. An issued QR URL is only shown once and must be stored securely.</p>
  <a href="/qr-card-preview" className="mt-4 inline-block text-sm font-semibold text-emerald-900 underline">Review the mission-driven card design</a>
  {error&&<p role="alert" className="mt-5 rounded-xl border border-red-300 bg-red-50 p-3 text-red-800">{error}</p>}
  <section className="mt-7 rounded-3xl border bg-white p-6">
   <h2 className="text-xl font-bold">Operator action</h2>
   <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={submit}>
    <label className="text-sm font-semibold">Action
     <select value={action} onChange={e=>setAction(e.target.value as Action)} className="mt-2 w-full rounded-xl border p-3">
      <option value="issue">Issue new QA placement</option><option value="replace">Reassign existing placement</option><option value="revoke">Revoke existing placement</option>
     </select>
    </label>
    {action!=="issue"&&<label className="text-sm font-semibold">Placement
     <select required value={placementId} onChange={e=>setPlacementId(e.target.value)} className="mt-2 w-full rounded-xl border p-3">
      <option value="">Select placement</option>
      {inventory?.placements.filter(p=>p.status==="active").map(p=><option key={p.id} value={p.id}>{p.placement_code} — {p.campaign_code}</option>)}
     </select>
    </label>}
    {action!=="revoke"&&<label className="text-sm font-semibold">Verified active driver
     <select required value={driverId} onChange={e=>setDriverId(e.target.value)} className="mt-2 w-full rounded-xl border p-3">
      <option value="">Select driver</option>
      {inventory?.drivers.map(d=><option key={d.id} value={d.id}>{d.driver_slug} ({d.city||"Area not listed"})</option>)}
     </select>
    </label>}
    {action==="issue"&&<label className="text-sm font-semibold">QA campaign code
     <input required maxLength={80} pattern="[a-z0-9][a-z0-9_-]*" value={campaignCode} onChange={e=>setCampaignCode(e.target.value)}
      className="mt-2 w-full rounded-xl border p-3"/>
    </label>}
    {action!=="revoke"&&<label className="text-sm font-semibold">Vehicle reference (internal, no VIN)
     <input required minLength={3} maxLength={100} value={vehicleReference} onChange={e=>setVehicleReference(e.target.value)}
      className="mt-2 w-full rounded-xl border p-3"/>
    </label>}
    <label className="text-sm font-semibold">Approval / QA ticket reference
     <input required minLength={3} maxLength={160} value={approvalReference} onChange={e=>setApprovalReference(e.target.value)}
      className="mt-2 w-full rounded-xl border p-3"/>
    </label>
    <div className="sm:col-span-2">
     <button disabled={busy||!inventory} className="rounded-xl bg-slate-900 px-6 py-3 font-bold text-white disabled:opacity-50">{busy?"Processing...":"Submit QA action"}</button>
    </div>
   </form>
   {issuedUrl&&<div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4" role="status">
    <p className="font-bold">One-time QA link (keep private)</p>
    <p className="mt-2 break-all font-mono text-xs">{issuedUrl}</p>
    <button className="mt-3 rounded-lg border bg-white px-3 py-2 text-sm" onClick={()=>void navigator.clipboard.writeText(issuedUrl)}>Copy once</button>
    <p className="mt-2 text-xs">Never place this test token in production displays.</p>
   </div>}
   {issuedQr&&<MissionSeatbackPrint qr={issuedQr}/>}
  </section>
  <section className="mt-7 rounded-3xl border bg-white p-6">
   <h2 className="text-xl font-bold">Current QA inventory</h2>
   <p className="mt-2 text-sm text-slate-600">{inventory?.placements.length||0} placements · {active.length} active assignments</p>
   {selected&&<p className="mt-2 text-xs text-slate-500">Selected: {selected.placement_code}</p>}
   <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm">
    <thead><tr>{["Placement","Campaign","Status","Driver (active assignment)"].map(h=><th key={h} className="border-b p-3">{h}</th>)}</tr></thead>
    <tbody>{inventory?.placements.map(p=><tr key={p.id}>
     <td className="border-b p-3">{p.placement_code}</td><td className="border-b p-3">{p.campaign_code}</td>
     <td className="border-b p-3">{p.status}</td><td className="border-b p-3">{inventory.drivers.find(d=>d.id===active.find(a=>a.placement_id===p.id)?.driver_id)?.driver_slug||"None"}</td>
    </tr>)}</tbody>
   </table></div>
  </section>
 </div></main>;
}

