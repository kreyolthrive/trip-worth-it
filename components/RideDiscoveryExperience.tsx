"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import PilotFeedbackForm from "./PilotFeedbackForm";
import {
  DISCOVERY_MOODS, discoveryPool, surprisePlace,
  type DiscoveryCounty, type DiscoveryMood, type DiscoveryPlace,
} from "@/lib/rlgRideDiscovery";

type Area = DiscoveryCounty | "all";
type Mood = DiscoveryMood | "all";

const moodIcons: Record<DiscoveryMood,string> = {
  hungry: "🍽️", adventurous: "🎨", relaxing: "🌿",
  romantic: "💛", shopping: "🛍️", curious: "✨",
  creative: "🎨", cultural: "🎵", beauty: "💆", nature: "🌿",
};

export default function RideDiscoveryExperience({ places, feedbackEnabled = false, surveyPreviewEnabled = false, rotation = 0 }: { places: DiscoveryPlace[]; feedbackEnabled?: boolean; surveyPreviewEnabled?: boolean; rotation?: number }) {
  const hasFounding = places.some((place) => place.foundingCollection && place.partnerApproved);
  const [collection, setCollection] = useState<"all" | "founding">(hasFounding ? "founding" : "all");
  const [page, setPage] = useState(0);
  const surveyVisible = feedbackEnabled || surveyPreviewEnabled;
  const [feedbackSlug, setFeedbackSlug] = useState("");
  const [county, setCounty] = useState<Area>("all");
  const [city, setCity] = useState("");
  const [mood, setMood] = useState<Mood>("all");
  const [surpriseIndex, setSurpriseIndex] = useState<number | null>(null);
  const availableCities = useMemo(() => [...new Set(places
    .filter((place) => (county === "all" || place.county === county) &&
      (collection === "all" || (place.foundingCollection && place.partnerApproved)))
    .map((place) => place.city))].sort((a, b) => a.localeCompare(b)), [places, county, collection]);
  const eligible = useMemo(() => discoveryPool(places, { county, city, mood, collection, rotation }), [places, county, city, mood, collection, rotation]);
  const matched = eligible.slice(page * 5, page * 5 + 5);
  const surveyBusinesses = eligible.filter(place => place.partnerApproved);
  const feedbackPlace = surveyBusinesses.find(place => place.slug === feedbackSlug);
  const surprise = surpriseIndex === null ? null : surprisePlace(eligible, surpriseIndex);

  function resetResults() {
    setPage(0);
    setSurpriseIndex(null);
    setFeedbackSlug("");
  }
  function chooseCollection(next: "all" | "founding") {
    setCollection(next);
    setCity("");
    resetResults();
  }

  function chooseCounty(next: Area) {
    setCounty(next);
    setCity("");
    resetResults();
  }
  function chooseCity(next: string) {
    setCity(next);
    resetResults();
  }
  function chooseMood(next: Mood) {
    setMood(next);
    resetResults();
  }
  function surpriseMe() {
    setFeedbackSlug("");
    setSurpriseIndex((index) => index === null ? 0 : index + 1);
  }

  return (
    <main className="min-h-screen bg-[#faf7f0] text-[#123840]">
      <div className="mx-auto max-w-5xl px-4 pb-16 pt-5 sm:px-8 sm:pt-8">
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#00666d]/15 pb-4">
          <a href="/discover" className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.12em] text-[#004d52]"><Image src="/Rider-Local-Guide-Logo.png" alt="" width={40} height={40} className="rounded-xl object-contain"/>Rider Local Guide</a>
          <span className="rounded-full border border-[#00666d]/20 bg-white px-3 py-2 text-xs font-bold text-[#004d52]">Miami-Dade + Broward</span>
        </header>
        <section className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#003f47] via-[#00575c] to-[#00797a] px-5 py-7 text-white shadow-[0_18px_50px_-28px_#003f47] sm:px-10 sm:py-12">
          <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-32 h-80 w-80 rounded-full border-[32px] border-[#ffd166]/20" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 right-3 h-64 w-64 rounded-full border-[1px] border-white/20" />
          <div className="relative max-w-2xl">
            <span className="inline-flex rounded-full bg-[#ffd166] px-3 py-2 text-[0.68rem] font-bold uppercase tracking-[0.12em] text-[#123840]">{surveyVisible ? "Founding pilot preview" : "Founding pilot in preparation"}</span>
            <h1 className="mt-5 max-w-[16ch] font-serif text-[2.45rem] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-6xl">Great businesses deserve to be discovered.</h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#f4fbf7] sm:text-lg">Behind every remarkable local business is someone who dared to dream. Discover hidden gems, experience their craft, and support independent businesses.</p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <a href="#mood-heading" className="inline-flex min-h-12 items-center rounded-full bg-[#ffd166] px-5 text-sm font-bold text-[#123840] transition hover:bg-[#ffe3a1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">Explore local businesses</a>
              {eligible.length > 0 && <a href="#discoveries-heading" onClick={surpriseMe} className="inline-flex min-h-12 items-center rounded-full border border-white/70 px-4 text-sm font-bold text-white transition hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">Surprise me <span aria-hidden="true" className="ml-2">↗</span></a>}
            </div>
            <p className="mt-4 text-xs font-semibold text-[#ffe3b0] sm:text-sm">Free to browse · No app or account needed</p>
            <div className="mt-2 flex flex-wrap gap-x-5">
              <a href="#our-story" className="inline-flex min-h-11 items-center text-xs font-semibold text-white underline underline-offset-4 sm:text-sm">Why we built this</a>
              {surveyVisible && <a href="#passenger-feedback" className="inline-flex min-h-11 items-center text-xs font-semibold text-white underline underline-offset-4 sm:text-sm">Passenger survey</a>}
            </div>
          </div>
        </section>

        <section aria-labelledby="mood-heading" className="mt-7 scroll-mt-5">
          <h2 id="mood-heading" className="font-serif text-2xl font-semibold tracking-tight sm:text-3xl">What are you in the mood for?</h2>
          <p className="mt-1 text-sm text-slate-600">Follow your curiosity instead of searching a directory.</p>
          <div role="group" aria-label="Discover by mood" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
            {DISCOVERY_MOODS.map((item) =>
              <button type="button" key={item.id} aria-pressed={mood===item.id} onClick={()=>chooseMood(item.id)}
                className={`flex min-h-14 items-center gap-2 rounded-xl border px-3 py-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00666d] ${mood===item.id ? "border-[#00666d] bg-[#00666d] text-white shadow-sm" : "border-[#00666d]/15 bg-white hover:border-[#00666d]"}`}>
                <span aria-hidden="true" className="shrink-0 text-lg">{moodIcons[item.id]}</span>
                <span className="min-w-0 text-sm font-semibold leading-tight">{item.label}</span>
              </button>)}
          </div>
          {mood!=="all" ? <button type="button" onClick={()=>chooseMood("all")} className="mt-3 text-sm font-semibold text-emerald-800 underline underline-offset-4">Show all moods</button> : null}
        </section>

        <section aria-labelledby="collection-heading" className="mt-6 scroll-mt-5 rounded-2xl border border-[#00666d]/15 bg-white p-4 sm:p-5">
          <h2 id="collection-heading" className="text-lg font-bold tracking-tight">Choose your discovery</h2>
          <div role="group" aria-label="Choose collection" className="mt-3 flex flex-wrap gap-2">
            <button type="button" aria-pressed={collection === "founding"} onClick={() => chooseCollection("founding")} className={`min-h-11 rounded-full border px-4 py-2 text-sm font-bold ${collection === "founding" ? "bg-[#00666d] text-white border-[#00666d]" : "bg-[#faf7f0] border-[#00666d]/15"}`}>Founding businesses</button>
            <button type="button" aria-pressed={collection === "all"} onClick={() => chooseCollection("all")} className={`min-h-11 rounded-full border px-4 py-2 text-sm font-bold ${collection === "all" ? "bg-[#00666d] text-white border-[#00666d]" : "bg-[#faf7f0] border-[#00666d]/15"}`}>All curated places</button>
          </div>
          {collection === "founding" && <p className="mt-2 text-sm text-slate-600">{hasFounding ? "A collection of currently approved founding businesses." : "The founding collection is awaiting independent review and approval. Browse all curated places in the meantime."}</p>}
        </section>

        <section aria-labelledby="area-heading" className="mt-3 rounded-2xl border border-[#00666d]/15 bg-white p-4 sm:p-5">
          <h2 id="area-heading" className="text-lg font-bold tracking-tight">Where would you like to explore?</h2>
          <p className="mt-1 text-sm text-slate-600">Choose a county and, if you like, a city or service area near your next stop. We never access your ride destination.</p>
          <div role="group" aria-label="Choose county" className="mt-4 flex flex-wrap gap-2">
            {(["all","Miami-Dade","Broward"] as const).map((value) =>
              <button key={value} type="button" aria-pressed={county===value} onClick={()=>chooseCounty(value)}
                className={`min-h-11 rounded-full border px-4 py-2 text-sm font-bold transition ${county===value ? "border-[#00666d] bg-[#00666d] text-white" : "border-slate-200 bg-white text-slate-800 hover:border-emerald-600"}`}>
                {value==="all" ? "Both counties" : value}
              </button>)}
          </div>
          <div className="mt-4">
            <label htmlFor="discovery-city" className="block text-sm font-bold text-slate-800">City or service area (optional)</label>
            <select id="discovery-city" value={city} onChange={(event) => chooseCity(event.target.value)}
              className="mt-2 min-h-12 w-full rounded-xl border border-[#00666d]/25 bg-[#faf7f0] px-3 py-2 text-sm text-[#123840] focus-visible:outline-2 focus-visible:outline-[#00666d]">
              <option value="">All available areas</option>
              {availableCities.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>
        </section>

        <section aria-labelledby="discoveries-heading" className="mt-8 scroll-mt-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="discoveries-heading" className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">A few places to explore</h2>
            </div>
            <button type="button" disabled={eligible.length===0} onClick={surpriseMe}
              className="min-h-11 rounded-full bg-[#ffd166] px-5 py-2 text-sm font-bold text-[#123840] transition hover:bg-[#ffe3a1] disabled:cursor-not-allowed disabled:opacity-50">
              ✨ Surprise me
            </button>
          </div>
          {surprise ? <div role="status" aria-live="polite" className="mt-5 rounded-2xl border border-amber-300 bg-amber-50 p-5">
            <p className="text-xs font-black uppercase tracking-wide text-amber-900">Your surprise pick</p>
            <h3 className="mt-1 text-xl font-black">{surprise.name}</h3>
            <p className="mt-1 text-sm text-slate-700">{surprise.city} · {surprise.category}</p>
            {surprise.whyDiscover && <p className="mt-2 text-sm text-slate-700">{surprise.whyDiscover}</p>}
            <p className="mt-2 text-xs text-slate-600">{surprise.partnerApproved ? "Approved pilot participant" : "Independent public listing · Not a pilot partner"}</p>
            <a className="mt-3 inline-flex min-h-10 items-center font-bold text-emerald-900 underline underline-offset-4" href={`/go/${encodeURIComponent(surprise.slug)}`} target="_blank" rel="noopener noreferrer" onClick={()=>surveyVisible && surprise.partnerApproved && setFeedbackSlug(surprise.slug)}>Explore this place</a>
            {surveyVisible && surprise.partnerApproved && <a href="#passenger-feedback" onClick={()=>setFeedbackSlug(surprise.slug)} className="ml-4 inline-flex min-h-11 items-center text-sm font-semibold text-emerald-900 underline underline-offset-4">Share feedback</a>}
          </div> : null}
          {matched.length===0 ?
            <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-6">
              <p className="font-bold">No picks for that combination just yet.</p>
              <p className="mt-2 text-sm text-slate-600">Try another mood, clear the city filter, or choose another county. We only show places that match your selections.</p>
            </div> :
            <div className="mt-5 grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2">
              {matched.map((place) =>
                <article key={place.slug} className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#00666d]/15 bg-white shadow-[0_6px_24px_-16px_#003f47] transition hover:border-[#00666d]/40">
                  {place.imageUrl ? <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-[#eef4ed]">
                    <Image src={place.imageUrl} alt={place.imageAlt} fill sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 448px" className="object-cover"/>
                  </div> : null}
                  <div className="flex flex-1 flex-col border-t-[3px] border-[#e7b85a] p-5 sm:p-6">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="rounded bg-[#e9f4ef] px-2 py-1 text-[0.7rem] font-semibold leading-tight text-[#004d52]">{place.category}</p>
                      <p className="text-xs font-medium text-slate-600">{place.city} · {place.county}</p>
                    </div>
                    <h3 className="mt-3 break-words font-serif text-2xl font-semibold leading-tight tracking-tight text-[#123840]">{place.name}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-700">{place.description}</p>
                    {place.whyDiscover && <p className="mt-2 text-sm leading-6 text-slate-700"><span className="font-bold">Why discover it: </span>{place.whyDiscover}</p>}
                    {place.businessStory && <p className="mt-2 text-sm leading-6 text-slate-700"><span className="font-bold">Business story: </span>{place.businessStory}</p>}
                    <p className="mt-auto pt-4 text-xs text-slate-600">{place.partnerApproved ? "Approved pilot participant" : "Independent public listing · Not a pilot partner"}</p>
                    <a href={`/go/${encodeURIComponent(place.slug)}`} target="_blank" rel="noopener noreferrer" onClick={()=>surveyVisible && place.partnerApproved && setFeedbackSlug(place.slug)}
                       className="mt-4 inline-flex min-h-11 self-start items-center rounded-full bg-[#00575c] px-5 py-2 text-sm font-bold text-white transition hover:bg-[#003f47] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00666d]">
                      Explore this place ↗
                    </a>
                    {surveyVisible && place.partnerApproved && <a href="#passenger-feedback" onClick={()=>setFeedbackSlug(place.slug)} className="inline-flex min-h-11 self-start items-center text-sm font-semibold text-emerald-900 underline underline-offset-4">Share feedback</a>}

                  </div>
                </article>)}
            </div>}
          {eligible.length > 5 && <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600" aria-live="polite">Showing {page * 5 + 1}–{Math.min(page * 5 + 5, eligible.length)} of {eligible.length} places</p>
            <div className="flex gap-2">
              <button type="button" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))} className="min-h-11 rounded-full border border-slate-300 bg-white px-4 text-sm font-bold disabled:opacity-50">Previous</button>
              <button type="button" disabled={(page + 1) * 5 >= eligible.length} onClick={() => setPage((value) => value + 1)} className="min-h-11 rounded-full border border-slate-300 bg-white px-4 text-sm font-bold disabled:opacity-50">More places</button>
            </div>
          </div>}
        </section>
        <section aria-labelledby="support-local-heading" className="mt-8 rounded-2xl border border-[#00666d]/20 bg-[#edf5ee] p-6 sm:p-8">
          <h2 id="support-local-heading" className="text-xl font-black text-emerald-950">Help us support local businesses.</h2>
          <p className="mt-3 text-sm leading-6 text-slate-800">If you visit a business you discovered here, please let them know you found it through <strong>Rider Local Guide</strong>.</p>
          <p className="mt-3 text-sm leading-6 text-slate-800">Your support helps us improve your discovery experience and give remarkable local businesses the visibility they deserve.</p>
        </section>

        {surveyVisible && <section id="passenger-feedback" aria-label="Passenger survey" className="mt-9 scroll-mt-6">
          <PilotFeedbackForm key={feedbackPlace?.slug ?? "guide"} kind="passenger"
            businesses={surveyBusinesses.map(place=>({slug:place.slug,name:place.name}))}
            initialBusinessSlug={feedbackPlace?.slug ?? ""} previewOnly={!feedbackEnabled}/>
        </section>}

        <section id="our-story" aria-labelledby="our-story-heading" className="mt-9 scroll-mt-6 overflow-hidden rounded-[1.75rem] border border-[#00666d]/15 bg-white shadow-[0_12px_40px_-28px_#003f47]">
          <div className="bg-[#004d52] px-6 py-9 text-white sm:px-10 sm:py-12">
            <h2 id="our-story-heading" className="font-serif text-3xl font-semibold tracking-tight text-[#ffd166] sm:text-4xl">Our founding charter</h2>
            <p className="mt-4 max-w-[22ch] font-serif text-3xl font-semibold leading-tight tracking-tight sm:text-5xl">Excellence deserves visibility.</p>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#f4fbf7] sm:text-lg">Behind remarkable independent businesses are people with extraordinary stories. They see more than money: they see a purpose, a craft and an opportunity to serve. Many devote their time and resources to exceptional experiences but cannot afford thousands of dollars in advertising. Their lack of visibility is not a reflection of their talent.</p>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#f4fbf7] sm:text-lg">We created Rider Local Guide to champion those businesses. The quality of their work should matter more than the size of their advertising budget. We defend excellence, authenticity, fair opportunity and transparent discovery.</p>
          </div>
          <div className="px-6 py-8 sm:px-10 sm:py-10">
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="min-w-0 sm:col-span-2">
                <h3 className="text-lg font-bold text-[#004d52]">Our purpose</h3>
                <p className="mt-2 text-lg leading-relaxed">Give remarkable independent businesses the recognition they deserve.</p>
              </div>
              <div className="min-w-0 border-t border-[#00666d]/15 pt-5">
                <h3 className="text-lg font-bold text-[#004d52]">Our mission</h3>
                <p className="mt-2 text-sm leading-7 text-slate-700 sm:text-base">Champion entrepreneurs who build with passion, compassion and purpose by connecting them with people who appreciate exceptional quality, authentic experiences and meaningful service.</p>
              </div>
              <div className="min-w-0 border-t border-[#00666d]/15 pt-5">
                <h3 className="text-lg font-bold text-[#004d52]">Our vision</h3>
                <p className="mt-2 text-sm leading-7 text-slate-700 sm:text-base">Build a nationwide discovery platform where the quality of a business matters more than the size of its marketing budget.</p>
              </div>
            </div>

            <h3 className="mt-9 font-serif text-2xl font-semibold tracking-tight text-[#123840] sm:text-3xl">What we stand for</h3>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              {[
                ["Excellence", "Champion exceptional quality, regardless of business size."],
                ["Authenticity", "Celebrate real entrepreneurs and their stories."],
                ["Compassion", "Recognize businesses that genuinely care about the people they serve."],
                ["Fair opportunity", "Never require payment to qualify for organic discovery."],
                ["Integrity", "Protect the independence and credibility of our recommendations."],
                ["Community", "Help local entrepreneurs thrive together."],
                ["Sustainability", "Generate revenue by empowering businesses, not exploiting their need for visibility."],
              ].map(([value, description]) => (
                <div key={value} className="min-w-0 rounded-xl border border-[#00666d]/15 bg-[#faf7f0] p-4">
                  <dt className="font-bold text-[#004d52]">{value}</dt>
                  <dd className="mt-1 text-sm leading-6 text-slate-700">{description}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-8 rounded-2xl border border-[#d9b65e]/60 bg-[#fff5dc] p-6 sm:p-8">
              <h3 className="text-sm font-bold text-[#795414]">Our non-negotiable pledge</h3>
              <blockquote className="mt-2 border-l-4 border-[#d9b65e] pl-4 font-serif text-2xl font-semibold leading-tight tracking-tight text-[#123840] sm:text-4xl">Visibility should be earned, not bought.</blockquote>
              <p className="mt-4 text-sm leading-7 text-[#123840] sm:text-base">No subscription, advertising budget or commercial relationship should compromise our business selection criteria or influence organic recommendations. Qualified independent businesses can be considered for free discovery; any future paid tools must create additional value, not purchase organic visibility.</p>
            </div>

            <div className="mt-8 max-w-2xl">
              <h3 className="font-serif text-2xl font-semibold tracking-tight text-[#123840] sm:text-3xl">The ride is only the beginning.</h3>
              <p className="mt-3 text-sm leading-7 text-slate-700 sm:text-base">We are preparing to begin in South Florida, connecting curious riders with remarkable local entrepreneurs. Our ambition is to bring meaningful discovery beyond the car, into neighborhoods, community spaces and eventually communities across the country.</p>
              <p className="mt-3 text-lg font-bold text-[#004d52]">We don&apos;t just help people discover businesses. We help remarkable businesses be discovered.</p>
              <p className="mt-4 text-sm leading-7 text-slate-700 sm:text-base">Explore their stories. Experience their services. Support their dreams. If you visit a business you discovered here, let them know Rider Local Guide brought you there.</p>
              <p className="mt-4 font-serif text-2xl font-semibold text-[#004d52]">Discover local. Support independent.</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <a href="#mood-heading" className="inline-flex min-h-11 items-center rounded-full bg-[#00575c] px-5 py-2 text-sm font-bold text-white hover:bg-[#003f47] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00666d]">Explore local businesses</a>
                <a href="/nominate" className="inline-flex min-h-11 items-center rounded-full border border-[#00666d]/35 px-5 py-2 text-sm font-bold text-[#004d52] hover:bg-[#edf5ee] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00666d]">Nominate a remarkable business</a>
              </div>
            </div>
          </div>
        </section>

        <footer className="mt-8 rounded-2xl border border-[#00666d]/10 bg-white p-5 text-sm leading-6 text-slate-600 sm:p-8">
          <p className="font-bold text-slate-900">About our founding pilot</p>
          <p className="mt-2">Independent public listings are not endorsements or evidence of a pilot partnership. Check a business&apos;s current details before visiting. An outbound click does not prove a purchase, and scanning a QR code does not earn a driver a reward.</p>
          <nav aria-label="More about Rider Local Guide" className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
            <a className="inline-flex min-h-11 items-center font-bold text-emerald-900 underline underline-offset-4" href="/miami?view=all">Browse the full local guide</a>
            <a className="inline-flex min-h-11 items-center font-bold text-emerald-900 underline underline-offset-4" href="/driver-survey">Driver recruitment survey</a>
            <a className="inline-flex min-h-11 items-center font-bold text-emerald-900 underline underline-offset-4" href="/business-pilot">For local businesses</a>
          </nav>
        </footer>
      </div>
    </main>
  );
}


