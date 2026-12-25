"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import TrackedOutboundLink from "@/components/TrackedOutboundLink";
import {
  selectRiderDiscoveries,
  type DiscoveryCounty,
  type RiderDiscoveryPick,
  type RiderMood,
} from "@/lib/riderDiscovery";

const moods: { value: RiderMood; label: string; icon: string }[] = [
  { value: "hungry", label: "Hungry", icon: "🍽️" },
  { value: "adventure", label: "Adventure", icon: "🎨" },
  { value: "relax", label: "Relax", icon: "🌿" },
  { value: "romantic", label: "Romantic", icon: "❤️" },
  { value: "shopping", label: "Shopping", icon: "🛍️" },
];

const moodsByLabel: Record<RiderMood, string> = {
  all: "Handpicked to explore",
  hungry: "A little something delicious",
  adventure: "An experience worth discovering",
  relax: "Take your time, discover more",
  romantic: "A memorable next stop",
  shopping: "Independent finds and favorites",
  surprise: "Your discovery moment",
};

function iconFor(category: string): string {
  if (category === "Food & Restaurants") return "🍽️";
  if (category === "Events / Attractions") return "🎨";
  if (category === "Shopping & Local Finds") return "🛍️";
  if (category === "Care & Recovery") return "🌿";
  return "📍";
}

export default function RiderDiscoveryExperience({
  picks,
}: {
  picks: RiderDiscoveryPick[];
}) {
  const [mood, setMood] = useState<RiderMood>("all");
  const [county, setCounty] = useState<DiscoveryCounty>("all");
  const [surpriseIndex, setSurpriseIndex] = useState(0);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);

  const suggestions = useMemo(
    () => selectRiderDiscoveries(picks, mood, county, surpriseIndex),
    [picks, mood, county, surpriseIndex]
  );
  const selected = suggestions.find((place) => place.slug === selectedSlug) ?? null;

  function chooseMood(next: RiderMood) {
    setMood(next);
    setSelectedSlug(null);
    if (next === "surprise") setSurpriseIndex((index) => index + 1);
  }

  function chooseCounty(next: DiscoveryCounty) {
    setCounty(next);
    setSelectedSlug(null);
  }

  return (
    <>
      <section
        className="relative isolate overflow-hidden bg-[#08213b] text-white"
        aria-labelledby="rider-discovery-title"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center opacity-65"
          style={{
            backgroundImage:
              "url('/local-discovery/miami/little-havana.jpg')",
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#06182d]/95 via-[#06223c]/85 to-[#06223c]/35"
        />
        <div className="relative mx-auto max-w-6xl px-5 pb-28 pt-12 sm:px-8 sm:pb-36 sm:pt-24">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-2 text-[11px] font-bold uppercase tracking-[0.15em] text-white/90 backdrop-blur">
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#ff795c]" />
            South Florida · Discovery preview
          </p>
          <h1
            id="rider-discovery-title"
            className="mt-6 max-w-2xl text-[2.5rem] font-black leading-[1.05] tracking-[-0.055em] sm:text-6xl"
          >
            Your ride.
            <br />
            <span className="text-[#72d7de]">Your next discovery.</span>
          </h1>
          <p className="mt-5 max-w-lg text-base font-medium leading-7 text-white/90 sm:text-lg">
            You&apos;re already going somewhere. Discover local favorites,
            interesting places, and new experiences along the way.
          </p>
          <p className="mt-5 text-xs font-bold tracking-wide text-white/80">
            Free to explore · No app · No sign-in
          </p>
        </div>
      </section>

      <div className="relative z-10 mx-auto -mt-20 max-w-6xl px-3 sm:-mt-24 sm:px-8">
        <section
          aria-labelledby="mood-title"
          className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-[0_28px_80px_-42px_rgba(9,36,59,0.6)] sm:p-8"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.17em] text-[#087c90]">
                Start with a feeling
              </p>
              <h2
                id="mood-title"
                className="mt-2 text-2xl font-black tracking-tight text-[#102b50] sm:text-3xl"
              >
                What are you in the mood for?
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">
                One tap brings you a few ideas. No long searches, no endless scrolling.
              </p>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3">
            {moods.map((item) => {
              const active = mood === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseMood(item.value)}
                  className={
                    "btn-press flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border px-2 py-4 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#078ba7] focus-visible:ring-offset-2 " +
                    (active
                      ? "border-[#078ba7] bg-[#e7f6f8] text-[#07366b] shadow-sm"
                      : "border-slate-200 bg-[#f7fafb] text-slate-800 hover:border-[#93d5df] hover:bg-[#f0f9fa]")
                  }
                >
                  <span className="text-2xl" aria-hidden="true">{item.icon}</span>
                  <span className="text-xs font-extrabold sm:text-sm">{item.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => chooseMood("surprise")}
            className="btn-press mt-3 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#ff6b4a] px-5 text-sm font-black text-[#1d2534] shadow-[0_10px_25px_-15px_rgba(255,107,74,0.9)] hover:bg-[#ff8267] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c44930] focus-visible:ring-offset-2"
          >
            <span aria-hidden="true">✨</span> Surprise Me
            <span className="text-xs font-semibold opacity-80">— one unexpected find</span>
          </button>

          <div className="mt-6 border-t border-slate-100 pt-5">
            <label
              htmlFor="rider-discovery-county"
              className="block text-sm font-extrabold text-[#102b50]"
            >
              Where would you like to explore?
            </label>
            <select
              id="rider-discovery-county"
              value={county}
              onChange={(event) =>
                chooseCounty(event.target.value as DiscoveryCounty)
              }
              className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 focus:border-[#078ba7] focus:outline-none focus:ring-2 focus:ring-[#078ba7]/25 sm:max-w-sm"
            >
              <option value="all">Across Miami-Dade &amp; Broward</option>
              <option value="Miami-Dade">Miami-Dade County</option>
              <option value="Broward">Broward County</option>
            </select>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Choose an area yourself. We don&apos;t access your rideshare trip or precise location.
            </p>
          </div>
        </section>
      </div>

      <section
        id="rider-discoveries"
        aria-labelledby="rider-discoveries-title"
        className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-14 pt-12 sm:px-8 sm:pt-16"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.17em] text-[#078ba7]">
              The discovery moment
            </p>
            <h2
              id="rider-discoveries-title"
              className="mt-2 text-2xl font-black tracking-tight text-[#102b50] sm:text-4xl"
            >
              {moodsByLabel[mood]}
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">
              A small selection from our public local guide. Independent listings
              are not endorsements or paid partnerships.
            </p>
          </div>
          {mood !== "all" ? (
            <button
              type="button"
              onClick={() => chooseMood("all")}
              className="min-h-10 rounded-full border border-slate-300 bg-white px-4 text-xs font-extrabold text-slate-700 hover:border-[#078ba7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#078ba7]"
            >
              Reset discovery
            </button>
          ) : null}
        </div>

        {suggestions.length === 0 ? (
          <div className="mt-6 rounded-[1.75rem] border border-slate-200 bg-white p-7">
            <h3 className="text-lg font-black text-[#102b50]">
              We&apos;re still discovering this combination.
            </h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              There are no curated picks for that mood and county yet.
              Try another mood or explore both counties.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {suggestions.map((place) => {
              const open = selectedSlug === place.slug;
              return (
                <article
                  key={place.slug}
                  className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white shadow-[0_22px_60px_-44px_rgba(8,34,65,0.72)]"
                >
                  {place.imageUrl ? (
                    <div className="relative h-36 bg-slate-100">
                      <Image
                        src={place.imageUrl}
                        alt={place.name}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        className="object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex h-36 items-center justify-center bg-gradient-to-br from-[#e0f4f7] via-[#f1f8f9] to-[#e9eff6]">
                      <span className="text-5xl" aria-hidden="true">
                        {iconFor(place.category)}
                      </span>
                    </div>
                  )}
                  <div className="p-5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#087c90]">
                      {place.city} · {place.county}
                    </p>
                    <h3 className="mt-2 text-lg font-black leading-tight text-[#102b50]">
                      {place.name}
                    </h3>
                    <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">
                      {place.description}
                    </p>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setSelectedSlug(open ? null : place.slug)}
                      className="mt-4 min-h-11 w-full rounded-full border border-[#078ba7]/25 bg-[#eaf7f9] px-4 text-sm font-extrabold text-[#07366b] hover:bg-[#d6f0f4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#078ba7]"
                    >
                      {open ? "Close details" : "Why explore this?"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {selected ? (
          <div
            id="rider-place-details"
            className="mt-5 rounded-[2rem] border border-[#b5dfe5] bg-white p-6 shadow-[0_20px_70px_-48px_rgba(4,35,55,0.5)] sm:p-8"
          >
            <p className="text-xs font-black uppercase tracking-[0.16em] text-[#078ba7]">
              A closer look
            </p>
            <h3 className="mt-2 text-2xl font-black text-[#102b50]">
              {selected.name}
            </h3>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-700">
              {selected.description}
            </p>
            <p className="mt-3 text-sm font-bold text-slate-600">
              {selected.address || selected.city + ", " + selected.county + " County"}
            </p>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              {selected.pilotStatus === "sponsored"
                ? "Sponsored listing."
                : "Public listing. No business partnership or exclusive offer is implied."}
              {" "}Confirm operating details directly before visiting.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <TrackedOutboundLink
                businessSlug={selected.slug}
                className="btn-press inline-flex min-h-12 items-center justify-center rounded-full bg-[#102b50] px-6 text-sm font-black text-white hover:bg-[#183d6b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#078ba7] focus-visible:ring-offset-2"
              >
                Explore this place ↗
              </TrackedOutboundLink>
              {selected.address && !/service area|unconfirmed/i.test(selected.address) ? (
                <a
                  href={
                    "https://www.google.com/maps/search/?api=1&query=" +
                    encodeURIComponent(selected.name + ", " + selected.address)
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-press inline-flex min-h-12 items-center justify-center rounded-full border border-slate-300 bg-white px-6 text-sm font-black text-slate-800 hover:border-[#078ba7]"
                >
                  Find on map ↗
                </a>
              ) : null}
            </div>
          </div>
        ) : null}

        {mood === "surprise" && suggestions.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setSurpriseIndex((index) => index + 1);
              setSelectedSlug(null);
            }}
            className="mt-5 min-h-12 rounded-full bg-[#ff6b4a] px-6 text-sm font-black text-[#1d2534] hover:bg-[#ff8267] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c44930]"
          >
            ✨ Surprise me again
          </button>
        ) : null}
      </section>

      <section className="bg-white py-12">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="grid gap-6 rounded-[2rem] bg-[#0a2946] p-6 text-white sm:grid-cols-2 sm:p-10">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.17em] text-[#7fe1e3]">
                More than a directory
              </p>
              <h2 className="mt-3 text-2xl font-black leading-tight sm:text-3xl">
                One ride. One new discovery.
              </h2>
              <p className="mt-3 text-sm leading-7 text-white/80">
                Explore at your own pace. The guide is independent of your driver
                and does not require a sales pitch, an account, or a purchase.
              </p>
            </div>
            <div className="flex flex-col justify-center gap-3">
              <a
                href="/miami?view=all"
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-white px-5 text-sm font-black text-[#102b50] hover:bg-[#e8f4f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7fe1e3]"
              >
                Browse the full local guide
              </a>
              <p className="text-center text-xs leading-5 text-white/70">
                Miami-Dade &amp; Broward · Public listings · No app needed
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
