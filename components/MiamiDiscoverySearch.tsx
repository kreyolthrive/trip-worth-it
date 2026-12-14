"use client";

import { useMemo, useState, type FormEvent } from "react";

const quickFilters = [
  { label: "All", value: "" },
  { label: "Food", value: "food restaurants" },
  { label: "Beauty", value: "beauty barber" },
  { label: "Auto", value: "auto mechanic" },
  { label: "Tax / Legal", value: "tax legal" },
  { label: "Care", value: "care recovery" },
  { label: "Events", value: "events attractions" },
  { label: "Shopping", value: "shopping local finds" },
];

function applyDiscoveryFilter(value: string, county: "all" | "miami-dade" | "broward") {
  const normalize = (text: string) =>
    text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const normalized = normalize(value);
  const cards = Array.from(
    document.querySelectorAll<HTMLElement>("[data-discovery-card]")
  );

  let visibleCount = 0;

  cards.forEach((card) => {
    const searchable = normalize(card.dataset.discoverySearch ?? "");
    const matchingText = !normalized || searchable.includes(normalized);
    const matchingCounty = county === "all" || (county === "miami-dade" ? card.dataset.countyMiamiDade === "true" : card.dataset.countyBroward === "true");
    const visible = matchingText && matchingCounty;
    card.hidden = !visible;
    if (visible) visibleCount += 1;
  });

  document
    .querySelectorAll<HTMLElement>("[data-discovery-section]")
    .forEach((section) => {
      const hasVisibleCard = Boolean(
        section.querySelector("[data-discovery-card]:not([hidden])")
      );
      section.hidden = !hasVisibleCard;
    });

  return visibleCount;
}

export default function MiamiDiscoverySearch({ fullDirectory = false }: { fullDirectory?: boolean }) {
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [county, setCounty] = useState<"all" | "miami-dade" | "broward">("all");
  const [resultCount, setResultCount] = useState<number | null>(null);

  const status = useMemo(() => {
    if (resultCount === null) return "Search Miami-Dade and Broward businesses and experiences";
    if (resultCount === 0) return fullDirectory ? "No matching directory listings yet" : "No matches in curated picks. Try the full directory.";
    return `${resultCount} local ${resultCount === 1 ? "match" : "matches"}`;
  }, [resultCount, fullDirectory]);

  function runSearch(value: string, shouldScroll = true) {
    const count = applyDiscoveryFilter(value, county);
    setResultCount(count);

    if (shouldScroll && count > 0) {
      document
        .querySelector<HTMLElement>("[data-discovery-card]:not([hidden])")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActiveFilter("");
    runSearch(query);
  }

  function handleCountyFilter(nextCounty: "all" | "miami-dade" | "broward") {
    setCounty(nextCounty);
    runSearchWithCounty(activeFilter || query, nextCounty);
  }

  function runSearchWithCounty(value: string, selectedCounty: "all" | "miami-dade" | "broward") {
    setResultCount(applyDiscoveryFilter(value, selectedCounty));
  }

  function handleQuickFilter(value: string) {
    setActiveFilter(value);
    setQuery("");
    runSearch(value);
  }

  return (
    <div className="mt-4 max-w-3xl rounded-[1.5rem] border border-white/20 bg-slate-950 p-2.5 shadow-2xl backdrop-blur-xl sm:mt-8 sm:rounded-[1.75rem] sm:p-4">
      <form onSubmit={handleSubmit} className="flex gap-2 sm:gap-3">
        <label className="sr-only" htmlFor="miami-discovery-search">
          Search Miami businesses and experiences
        </label>
        <input
          id="miami-discovery-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Food, shopping, mechanic, recovery care…"
          className="min-h-11 min-w-0 flex-1 rounded-full border border-white/20 bg-white px-4 text-xs font-semibold text-slate-950 outline-none placeholder:text-slate-400 focus:border-cyan-300 focus:ring-2 focus:ring-cyan-300/40 sm:min-h-12 sm:px-5 sm:text-sm"
        />
        <button
          type="submit"
          className="min-h-11 rounded-full bg-cyan-400 px-4 text-xs font-black text-slate-950 transition hover:bg-cyan-300 focus:outline-none focus:ring-2 focus:ring-cyan-200 sm:min-h-12 sm:px-6 sm:text-sm"
        >
          <span className="sm:hidden">Search</span>
          <span className="hidden sm:inline">Search Miami</span>
        </button>
      </form>

      <div className="mt-2 flex gap-2 overflow-x-auto pb-1 sm:mt-3 sm:flex-wrap sm:overflow-visible sm:pb-0" aria-label="Quick filters">
        {quickFilters.map((filter) => (
          <button
            key={filter.label}
            type="button"
            aria-pressed={activeFilter === filter.value}
            onClick={() => handleQuickFilter(filter.value)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-black transition sm:py-2 sm:text-xs ${
              activeFilter === filter.value
                ? "border-cyan-300 bg-cyan-300 text-slate-950"
                : "border-white/25 bg-white/10 text-white hover:bg-white/20"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Filter by service county">
        <span className="text-xs font-bold text-white">Service area</span>
        {([
          ["all", "Both counties"],
          ["miami-dade", "Miami-Dade"],
          ["broward", "Broward"],
        ] as const).map(([value, label]) => (
          <button key={value} type="button" onClick={() => handleCountyFilter(value)}
            aria-pressed={county === value}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold ${county === value ? "border-cyan-300 bg-cyan-300 text-slate-950" : "border-white/30 bg-white/10 text-white hover:bg-white/20"}`}>
            {label}
          </button>
        ))}
      </div>
      {!fullDirectory ? <a href="/miami?view=all" className="mt-3 inline-flex rounded-full border border-white/25 px-4 py-2 text-xs font-black text-cyan-200 hover:bg-white/10">Browse every business in the full directory</a> : null}
      <p className="mt-3 hidden px-1 text-xs font-semibold text-white/70 sm:block" aria-live="polite">
        {status}
      </p>
    </div>
  );
}
