"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import {
  DISCOVERY_MOODS, discoverPlaces, surprisePlace,
  type DiscoveryCounty, type DiscoveryMood, type DiscoveryPlace,
} from "@/lib/rlgRideDiscovery";

type Area = DiscoveryCounty | "all";
type Mood = DiscoveryMood | "all";

const moodIcons: Record<DiscoveryMood,string> = {
  hungry: "🍽️", adventurous: "🎨", relaxing: "🌿",
  romantic: "💛", shopping: "🛍️", curious: "✨",
};

export default function RideDiscoveryExperience({ places }: { places: DiscoveryPlace[] }) {
  const [county, setCounty] = useState<Area>("all");
  const [city, setCity] = useState("");
  const [mood, setMood] = useState<Mood>("all");
  const [surpriseIndex, setSurpriseIndex] = useState<number | null>(null);
  const availableCities = useMemo(() => [...new Set(places
    .filter((place) => county === "all" || place.county === county)
    .map((place) => place.city))].sort((a, b) => a.localeCompare(b)), [places, county]);
  const matched = useMemo(() => discoverPlaces(places, { county, city, mood }), [places, county, city, mood]);
  const surprise = surpriseIndex === null ? null : surprisePlace(matched, surpriseIndex);

  function chooseCounty(next: Area) {
    setCounty(next);
    setCity("");
    setSurpriseIndex(null);
  }
  function chooseCity(next: string) {
    setCity(next);
    setSurpriseIndex(null);
  }
  function chooseMood(next: Mood) {
    setMood(next);
    setSurpriseIndex(null);
  }
  function surpriseMe() {
    setSurpriseIndex((index) => index === null ? 0 : index + 1);
  }

  return (
    <main className="min-h-screen bg-[#f6f4ee] text-slate-950">
      <div className="mx-auto max-w-3xl px-4 pb-20 pt-7 sm:px-6">
        <header className="mb-7 flex items-center justify-between gap-4">
          <a href="/discover" className="text-sm font-black uppercase tracking-[0.19em] text-emerald-950">Rider Local Guide</a>
          <span className="rounded-full border border-emerald-900/15 bg-white/75 px-3 py-2 text-xs font-bold text-emerald-950">Miami-Dade + Broward</span>
        </header>
        <section className="rounded-[2rem] bg-emerald-950 px-6 py-9 text-white sm:px-9 sm:py-11">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-lime-200">Your ride-connected discovery companion</p>
          <h1 className="mt-4 max-w-xl text-4xl font-black leading-tight tracking-tight sm:text-5xl">Your ride.<br/>Your next discovery.</h1>
          <p className="mt-4 max-w-lg text-base leading-7 text-emerald-50">Discover extraordinary local businesses you might otherwise never find. No download, account, or trip tracking needed.</p>
          <p className="mt-5 text-xs font-medium text-emerald-100">Free to browse · Independent discovery · Early South Florida pilot</p>
        </section>

        <section aria-labelledby="area-heading" className="mt-9">
          <h2 id="area-heading" className="text-xl font-black">Where would you like to explore?</h2>
          <p className="mt-1 text-sm text-slate-600">Choose a county and, if you like, a city or service area near your next stop. We never access your ride destination.</p>
          <div role="group" aria-label="Choose county" className="mt-4 flex flex-wrap gap-2">
            {(["all","Miami-Dade","Broward"] as const).map((value) =>
              <button key={value} type="button" aria-pressed={county===value} onClick={()=>chooseCounty(value)}
                className={`min-h-11 rounded-full border px-4 py-2 text-sm font-bold transition ${county===value ? "border-emerald-900 bg-emerald-900 text-white" : "border-slate-200 bg-white text-slate-800 hover:border-emerald-600"}`}>
                {value==="all" ? "Both counties" : value}
              </button>)}
          </div>
          <div className="mt-4">
            <label htmlFor="discovery-city" className="block text-sm font-bold text-slate-800">City or service area (optional)</label>
            <select id="discovery-city" value={city} onChange={(event) => chooseCity(event.target.value)}
              className="mt-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-700">
              <option value="">All available areas</option>
              {availableCities.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
        </section>

        <section aria-labelledby="mood-heading" className="mt-9">
          <h2 id="mood-heading" className="text-xl font-black">What are you in the mood for?</h2>
          <p className="mt-1 text-sm text-slate-600">Follow your curiosity instead of searching a directory.</p>
          <div role="group" aria-label="Discover by mood" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {DISCOVERY_MOODS.map((item) =>
              <button type="button" key={item.id} aria-pressed={mood===item.id} onClick={()=>chooseMood(item.id)}
                className={`flex min-h-24 flex-col items-start justify-center rounded-2xl border p-4 text-left transition ${mood===item.id ? "border-emerald-900 bg-emerald-50 ring-1 ring-emerald-900" : "border-slate-200 bg-white hover:border-emerald-600"}`}>
                <span aria-hidden="true" className="text-2xl">{moodIcons[item.id]}</span>
                <span className="mt-2 text-sm font-black">{item.label}</span>
              </button>)}
          </div>
          {mood!=="all" ? <button type="button" onClick={()=>chooseMood("all")} className="mt-3 text-sm font-semibold text-emerald-800 underline underline-offset-4">Show all moods</button> : null}
        </section>

        <section aria-labelledby="discoveries-heading" className="mt-10">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-800">Local discovery preview</p>
              <h2 id="discoveries-heading" className="mt-1 text-2xl font-black">A few places to explore</h2>
            </div>
            <button type="button" disabled={matched.length===0} onClick={surpriseMe}
              className="min-h-11 rounded-full bg-amber-300 px-5 py-2 font-black text-slate-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-50">
              ✨ Surprise me
            </button>
          </div>
          {surprise ? <div role="status" aria-live="polite" className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-5">
            <p className="text-xs font-black uppercase tracking-wide text-amber-900">Your surprise pick</p>
            <h3 className="mt-1 text-xl font-black">{surprise.name}</h3>
            <p className="mt-1 text-sm text-slate-700">{surprise.city} · {surprise.category}</p>
            <a className="mt-3 inline-flex min-h-10 items-center font-bold text-emerald-900 underline underline-offset-4" href={`/go/${encodeURIComponent(surprise.slug)}`} target="_blank" rel="noopener noreferrer">Explore this place</a>
          </div> : null}
          {matched.length===0 ?
            <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-6">
              <p className="font-bold">No picks for that combination just yet.</p>
              <p className="mt-2 text-sm text-slate-600">Try another mood, clear the city filter, or choose another county. We only show places that match your selections.</p>
            </div> :
            <div className="mt-5 grid gap-4">
              {matched.map((place) =>
                <article key={place.slug} className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm sm:flex">
                  {place.imageUrl ? <div className="relative h-48 shrink-0 bg-slate-100 sm:h-auto sm:w-48">
                    <Image src={place.imageUrl} alt={place.imageAlt} fill sizes="(max-width: 640px) 100vw, 192px" className="object-cover"/>
                  </div> : <div aria-hidden="true" className="flex h-36 items-center justify-center bg-emerald-50 text-4xl sm:h-auto sm:w-48">📍</div>}
                  <div className="p-5">
                    <p className="text-xs font-bold text-emerald-800">{place.city} · {place.county}</p>
                    <h3 className="mt-2 text-xl font-black">{place.name}</h3>
                    <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-700">{place.description}</p>
                    <p className="mt-2 text-xs text-slate-500">{place.partnerApproved ? "Approved pilot participant" : "Independent public listing · Not a pilot partner"}</p>
                    <a href={`/go/${encodeURIComponent(place.slug)}`} target="_blank" rel="noopener noreferrer"
                       className="mt-4 inline-flex min-h-11 items-center rounded-full bg-emerald-950 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-900">
                      Explore this place ↗
                    </a>
                  </div>
                </article>)}
            </div>}
        </section>
        <footer className="mt-9 rounded-2xl bg-white p-5 text-sm leading-6 text-slate-600">
          <p className="font-bold text-slate-900">Our mission</p>
          <p className="mt-2">Connect curious riders with remarkable independent businesses and help local entrepreneurs thrive through meaningful discovery.</p>
          <p className="mt-4 font-bold text-slate-900">About this early pilot</p>
          <p className="mt-2">Listings are curated from publicly available sources, not necessarily paid partnerships or endorsements. Check a business&apos;s current details before visiting. An outbound click does not prove a purchase, and scanning a QR code does not earn a driver a reward.</p>
          <a className="mt-3 inline-flex font-bold text-emerald-900 underline underline-offset-4" href="/miami">Browse the full local guide</a>
        </footer>
      </div>
    </main>
  );
}
