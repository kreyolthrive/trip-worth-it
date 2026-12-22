import DirectoryViewLink from "@/components/DirectoryViewLink";
import TrackedOutboundLink from "@/components/TrackedOutboundLink";
import { miamiPublicCatalog, getMiamiCatalogSections } from "@/lib/miamiCatalog";
import { getCuratedCatalogSections } from "@/lib/curatedCatalog";
import { getCurrentlyApprovedPilotSlugs } from "@/lib/rlgPublicationServer";
import MiamiDiscoverySearch from "@/components/MiamiDiscoverySearch";
import BusinessActionTracker from "@/components/BusinessActionTracker";
import BusinessMediaGallery from "@/components/BusinessMediaGallery";
import LocalDiscoveryTracker from "@/components/LocalDiscoveryTracker";
import PilotClickTracker from "@/components/PilotClickTracker";
import PilotPageTracker from "@/components/PilotPageTracker";
import type { Metadata } from "next";
import Image from "next/image";
import { Suspense, type ReactNode } from "react";
import MobileHeroBackground from "@/components/MobileHeroBackground";

type BusinessMedia = {
  slug: string;
  logoUrl?: string;
  imageUrl?: string;
  hoverImageUrl?: string;
  videoUrl?: string;
  hoverVideoUrl?: string;
  imageAlt?: string;
};

type FeaturedBusiness = BusinessMedia & {
  name: string;
  category: string;
  description: string;
  offer: string;
  cta: string;
  href: string;
  tone?: string;
};

type Category = {
  name: string;
  href: string;
  description: string;
  accent: string;
};

type BusinessListing = BusinessMedia & {
  name: string;
  category?: string;
  description: string;
  address?: string;
  city?: string;
  county?: string;
  serviceReach?: string;
  serviceCounties?: string[];
  listingType?: string;
  phone?: string;
  offer?: string;
  cta: string;
  href: string;
  tone?: string;
  pilotStatus?: "participating" | "unclaimed" | "sponsored";
  directoryRole?: "landmark" | "local";
};

type ListingSection = {
  id: string;
  title: string;
  eyebrow: string;
  listings: BusinessListing[];
};

/*
  MEDIA RULES:

  Put images and videos inside /public, then reference them without "public".

  Image example:
  public/local-discovery/businesses/business-slug/cover.jpg

  Use:
  imageUrl: "/local-discovery/businesses/business-slug/cover.jpg"

  Video example:
  public/local-discovery/businesses/business-slug/cover.mp4

  Use:
  videoUrl: "/local-discovery/businesses/business-slug/cover.mp4"

  imageUrl = cover image / poster image
  hoverImageUrl = second image on hover
  videoUrl = optional cover video
  hoverVideoUrl = optional second video on hover
  logoUrl = small business logo
  href = business website, booking link, phone number, or offer page
*/

const featuredBusinesses: FeaturedBusiness[] = miamiPublicCatalog
  .filter((business) => ["the-compere-touch", "leader-service", "riverfront-gondola-tours"].includes(business.slug))
  .map((business) => ({
    ...business,
    offer: business.offer ?? "Independent listing · no approved promotion",
  }));
const allListingSections: ListingSection[] = getMiamiCatalogSections();
const curatedListingSections: ListingSection[] = getCuratedCatalogSections();
const leadTargets = allListingSections.flatMap((section) =>
  section.listings.filter((listing) => listing.slug === "the-compere-touch").map((listing) => ({
    businessSlug: listing.slug, businessName: listing.name, category: section.title,
  }))
);
const categories: Category[] = [
 {name:"Food & Restaurants",href:"#food-restaurants",description:"Restaurants and coffee shops",accent:"border-orange-200 bg-orange-50 text-orange-950"},
 {name:"Beauty / Barber",href:"/business-pilot",description:"Pilot invitations open",accent:"border-fuchsia-200 bg-fuchsia-50 text-fuchsia-950"},
 {name:"Auto / Mechanic",href:"#auto-mechanic",description:"Vehicle help and repair",accent:"border-sky-200 bg-sky-50 text-sky-950"},
 {name:"Tax / Legal",href:"/business-pilot",description:"Pilot invitations open",accent:"border-indigo-200 bg-indigo-50 text-indigo-950"},
 {name:"Care & Recovery",href:"#care-recovery",description:"Home and family support",accent:"border-rose-200 bg-rose-50 text-rose-950"},
 {name:"Events / Attractions",href:"#events-attractions",description:"Tourism and culture",accent:"border-emerald-200 bg-emerald-50 text-emerald-950"},
 {name:"Shopping & Local Finds",href:"#shopping-local-finds",description:"Shops, gifts and local discoveries",accent:"border-amber-200 bg-amber-50 text-amber-950"},
];

/*
  HERO MEDIA:

  Keep 3 to 5 items here. Each `src` can be an image or a video.
  Supported video extensions: .mp4, .webm, .mov, and .m4v.

  Video example:
  {
    src: "/local-discovery/miami/brickell-night.jpg.mp4",
    poster: "/local-discovery/miami/brickell-night.jpg",
    alt: "Brickell and Downtown Miami at night",
    position: "50% 50%",
  }
*/
const miamiHeroMedia: Array<{
  src: string;
  alt: string;
  poster?: string;
  position?: string;
}> = [
  {
    src: "/local-discovery/miami/brickell-night.jpg.mp4",
    poster: "/local-discovery/miami/brickell-night.jpg",
    alt: "Brickell and Downtown Miami at night",
    position: "50% 50%",
  },
  {
    src: "/local-discovery/miami/brickell-night1.jpg",
    alt: "Brickell skyline and Miami city atmosphere",
    position: "50% 50%",
  },
  {
    src: "/local-discovery/miami/little-havana.jpg",
    alt: "Little Havana street scene in Miami",
    position: "50% 50%",
  },
  {
    src: "/local-discovery/miami/wynwood.jpg",
    alt: "Colorful Wynwood-style Miami mural background",
    position: "50% 50%",
  },
  {
    src: "/local-discovery/miami/miami-food..jpg",
    alt: "Miami local food and late-night dining atmosphere",
    position: "50% 50%",
  },
];

const mobileHeroMedia = [
  {
    src: "/local-discovery/miami/wynwood.jpg",
    alt: "Wynwood Miami street art and local discovery",
    type: "image" as const,
  },
  {
    src: "/local-discovery/miami/brickell-night.jpg.mp4",
    alt: "Brickell Miami nightlife video",
    type: "video" as const,
  },
  {
    src: "/local-discovery/miami/brickell-night1.jpg",
    alt: "Brickell Miami night scene",
    type: "image" as const,
  },
  {
    src: "/local-discovery/miami/little-havana.jpg",
    alt: "Little Havana Miami local culture",
    type: "image" as const,
  },
];

export const metadata: Metadata = {
  title: "Miami Rider Local Guide | Curated Local Discovery",
  description:
    "A rider-friendly Miami local guide for food, care support, beauty, auto help, events, and useful local services. Take the driver survey at riderlocalguide.com/driver-survey.",
};

function isVideoSource(src?: string) {
  if (!src) return false;

  const cleanSrc = src.split("?")[0]?.toLowerCase() ?? "";

  return (
    cleanSrc.endsWith(".mp4") ||
    cleanSrc.endsWith(".webm") ||
    cleanSrc.endsWith(".mov") ||
    cleanSrc.endsWith(".m4v")
  );
}

function MiamiHeroGallery() {
  const mediaItems = miamiHeroMedia.slice(0, 5);
  const slideDuration = Math.max(mediaItems.length, 1) * 7;
  const slideShare = 100 / Math.max(mediaItems.length, 1);
  const fadeStart = Math.max(slideShare - 3, 1);

  return (
    <div className="absolute inset-0 bg-slate-950" aria-hidden="true">
      {mediaItems.map((media, index) => {
        const isVideo = isVideoSource(media.src);

        return (
          <div
            key={media.src}
            className="miami-hero-slide absolute inset-0 opacity-0"
            style={{
              animationDuration: `${slideDuration}s`,
              animationDelay: `${index * 7}s`,
            }}
          >
            {isVideo ? (
              <video
                className="h-full w-full object-cover"
                src={media.src}
                poster={media.poster}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
              />
            ) : (
              <div
                className="h-full w-full bg-cover bg-center"
                style={{
                  backgroundImage: `url('${media.src}')`,
                  backgroundPosition: media.position ?? "50% 50%",
                }}
              />
            )}
          </div>
        );
      })}

      <div className="absolute inset-0 hidden bg-gradient-to-r from-slate-950/90 via-slate-950/62 to-slate-950/25 sm:block" />
      <div className="absolute inset-0 hidden bg-gradient-to-t from-slate-950/75 via-transparent to-slate-950/20 sm:block" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent sm:hidden" />

      <style>{`
        @keyframes miamiHeroFade {
          0% { opacity: 0; transform: scale(1.04); }
          3% { opacity: 1; }
          ${fadeStart}% { opacity: 1; }
          ${slideShare}% { opacity: 0; }
          100% { opacity: 0; transform: scale(1); }
        }

        .miami-hero-slide {
          animation-name: miamiHeroFade;
          animation-timing-function: ease-in-out;
          animation-iteration-count: infinite;
        }

        .miami-hero-slide:first-child {
          opacity: 1;
        }

        @media (max-width: 639px) {
          .miami-hero-slide {
            display: none;
            animation: none;
            opacity: 0;
            transform: none;
          }

          .miami-hero-mobile-image {
            display: block;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .miami-hero-slide { animation: none; }
          .miami-hero-slide:not(:first-child) { display: none; }
        }

        @keyframes businessPrimaryMobile {
          0%, 42% { opacity: 1; transform: scale(1); }
          50%, 92% { opacity: 0; transform: scale(1.04); }
          100% { opacity: 1; transform: scale(1); }
        }

        @keyframes businessSecondaryMobile {
          0%, 42% { opacity: 0; transform: scale(1.04); }
          50%, 92% { opacity: 1; transform: scale(1); }
          100% { opacity: 0; transform: scale(1.04); }
        }

        @media (hover: none) and (pointer: coarse) {
          .business-media-has-alternate .business-primary-media {
            animation: businessPrimaryMobile 10s ease-in-out infinite;
          }

          .business-media-has-alternate .business-secondary-media {
            animation: businessSecondaryMobile 10s ease-in-out infinite;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .business-primary-media,
          .business-secondary-media {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

function getBusinessActionType(href: string, cta: string) {
  const lowerHref = href.toLowerCase();
  const lowerCta = cta.toLowerCase();

  if (lowerHref.startsWith("tel:")) return "call_click";

  if (lowerHref.includes("maps.google") || lowerCta.includes("direction")) {
    return "directions_click";
  }

  if (lowerHref.startsWith("http://") || lowerHref.startsWith("https://")) {
    return "website_click";
  }

  if (lowerCta.includes("offer")) return "offer_click";
  if (lowerCta.includes("save")) return "save_click";

  return "business_click";
}

function TrackingLink({
  href,
  children,
  className,
  event,
  category,
  business,
  action,
  businessSlug,
  businessName,
}: {
  href: string;
  children: ReactNode;
  className: string;
  event: string;
  category?: string;
  business?: string;
  action?: string;
  businessSlug?: string;
  businessName?: string;
}) {
  return (
    <a
      href={href}
      className={className}
      data-track-event={event}
      data-track-category={category}
      data-track-business={business}
      data-business-action={action}
      data-business-slug={businessSlug}
      data-business-name={businessName ?? business}
      data-business-category={category}
      target={isExternalHref(href) ? "_blank" : undefined}
      rel={isExternalHref(href) ? "noopener noreferrer" : undefined}
    >
      {children}
    </a>
  );
}

function BusinessLogo({
  business,
  size = "md",
}: {
  business: Pick<BusinessMedia, "logoUrl" | "slug"> & { name: string };
  size?: "sm" | "md";
}) {
  const sizeClass = size === "sm" ? "h-12 w-12 text-sm" : "h-16 w-16 text-base";
  const backgroundImage = business.logoUrl
    ? `url("${business.logoUrl}")`
    : undefined;

  return (
    <div
      className={`${sizeClass} relative shrink-0 overflow-hidden rounded-2xl border border-white bg-white shadow-[0_18px_38px_-24px_rgba(15,23,42,0.65)]`}
      aria-label={`${business.name} ${business.logoUrl ? "logo" : "initials; official logo not provided"}`}
    >
      {business.logoUrl ? (
        <div
          className="h-full w-full bg-contain bg-center bg-no-repeat"
          style={{ backgroundImage }}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-950 via-slate-800 to-cyan-700 font-black text-white">
          {getInitials(business.name)}
        </div>
      )}
    </div>
  );
}

function BusinessMediaPanel({
  business,
  compact = false,
}: {
  business: FeaturedBusiness | BusinessListing;
  compact?: boolean;
}) {
  const primary = business.videoUrl
    ? { src: business.videoUrl, type: "video" as const, poster: business.imageUrl }
    : business.imageUrl
      ? { src: business.imageUrl, type: "image" as const }
      : undefined;

  const secondary = business.hoverVideoUrl
    ? {
        src: business.hoverVideoUrl,
        type: "video" as const,
        poster: business.hoverImageUrl ?? business.imageUrl,
      }
    : business.hoverImageUrl
      ? { src: business.hoverImageUrl, type: "image" as const }
      : undefined;

  return (
    <div>
      <BusinessMediaGallery primary={primary} secondary={secondary} alt={business.imageAlt ?? business.name} compact={compact} />
      {!primary && !secondary ? <p className="mt-2 px-2 text-xs font-medium text-slate-500">Business photo not yet provided or approved.</p> : null}
    </div>
  );
}

function FeaturedCard({ business, currentlyApproved }: { business: FeaturedBusiness; currentlyApproved: boolean }) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[2.25rem] border border-slate-200 bg-white p-3 shadow-[0_28px_80px_-44px_rgba(15,23,42,0.78)] transition duration-500 hover:-translate-y-1 hover:shadow-[0_36px_90px_-44px_rgba(6,182,212,0.3)] sm:p-4">
      <BusinessMediaPanel business={business} />

      <div className="flex flex-1 flex-col px-2 pb-2 pt-5 sm:px-3">
        <div className="flex items-start gap-3">
          <BusinessLogo business={business} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-700">
            {business.category}
            </p>
            <h3 className="mt-1 text-2xl font-black leading-tight tracking-tight text-slate-950">
              {business.name}
            </h3>
          </div>
        </div>

        <p className="mt-4 text-sm leading-6 text-slate-600">
          {business.description}
        </p>
        <p className="mt-4 rounded-2xl bg-cyan-50 px-4 py-3 text-sm font-bold leading-5 text-cyan-950">
          {currentlyApproved ? (business.offer ?? "Currently approved pilot listing") : "Independent public listing · no current pilot-partner approval or special offer implied"}
        </p>

        <div className="mt-auto grid gap-3 pt-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <TrackedOutboundLink businessSlug={business.slug} className="btn-press inline-flex min-h-11 w-full items-center justify-center rounded-full bg-slate-950 px-5 text-sm font-black text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2">
            {business.cta}
          </TrackedOutboundLink>

          {business.slug === "the-compere-touch" && currentlyApproved ? <a
            href="#request-info"
            data-lead-business={business.name}
            data-lead-business-slug={business.slug}
            data-lead-category={business.category}
            data-track-event="lead_intent"
            data-track-category={business.category}
            data-track-business={business.name}
            data-business-action="request_info_click"
            data-business-slug={business.slug}
            data-business-name={business.name}
            data-business-category={business.category}
            className="btn-press inline-flex min-h-11 w-full items-center justify-center rounded-full border border-slate-200 bg-white px-5 text-sm font-black text-slate-950 hover:border-cyan-300 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2"
          >
            Request Info
          </a> : null}
        </div>
      </div>
    </article>
  );
}

function ListingCard({
  listing,
  section,
  currentlyApproved,
}: {
  listing: BusinessListing;
  section: ListingSection;
  currentlyApproved: boolean;
}) {
  return (
    <article
      data-discovery-card
      data-discovery-search={`${listing.name} ${listing.category ?? section.title} ${listing.description} ${listing.address ?? ""} ${listing.city ?? ""} ${listing.county ?? ""} ${listing.serviceCounties?.join(" ") ?? ""} ${listing.offer ?? ""}`}
      data-county-miami-dade={listing.serviceCounties?.includes("Miami-Dade") ? "true" : "false"}
      data-county-broward={listing.serviceCounties?.includes("Broward") ? "true" : "false"}
      data-service-reach={listing.serviceReach ?? "local"}
      className="group flex h-full flex-col overflow-hidden rounded-[2rem] border border-slate-200 bg-white p-3 shadow-[0_24px_70px_-42px_rgba(15,23,42,0.72)] transition duration-500 hover:-translate-y-1 hover:shadow-[0_32px_82px_-42px_rgba(6,182,212,0.28)] sm:p-4"
    >
      <BusinessMediaPanel business={listing} compact />

      <div className="flex flex-1 flex-col px-2 pb-2 pt-5 sm:px-3">
        <div className="flex items-start gap-3">
          <BusinessLogo business={listing} size="sm" />
          <div className="min-w-0 flex-1">
            <h3 className="text-xl font-black leading-tight tracking-tight text-slate-950 sm:text-2xl">
              {listing.name}
            </h3>
            <p className="mt-1 text-[11px] font-black uppercase tracking-[0.16em] text-cyan-700">
            {listing.category ?? section.title}
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-6 text-slate-600">
          {listing.description}
        </p>
        {listing.address ? <p className="mt-2 text-xs leading-5 text-slate-600">{listing.address}</p> : null}
        {listing.county ? (
          <div className="mt-2 space-y-1 text-xs font-bold text-cyan-900">
            <p>{listing.city} · {listing.county} County</p>
            <p>{listing.serviceReach === "countywide" ? `Serves ${listing.serviceCounties?.join(" and ")} counties` : "Local destination"}</p>
            <p className="text-slate-500">{listing.listingType === "regional_provider" ? "Regional service provider" : "Local business or attraction"}</p>
          </div>
        ) : null}
        <p className="mt-2 text-xs font-semibold text-slate-500">{currentlyApproved ? "Currently approved pilot merchant" : "Independent public listing · no current pilot-partner approval"}</p>

        {listing.offer && currentlyApproved ? (
          <p className="mt-4 rounded-2xl bg-cyan-50 px-3 py-2 text-sm font-black leading-5 text-cyan-950">
            {listing.offer}
          </p>
        ) : null}

        <div className="mt-auto grid gap-2 pt-5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <TrackedOutboundLink businessSlug={listing.slug} className="btn-press inline-flex min-h-10 w-full items-center justify-center rounded-full bg-slate-950 px-4 text-sm font-black text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2">
          {listing.cta}
        </TrackedOutboundLink>
        {listing.address && !/service area|unconfirmed/i.test(listing.address) ? <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(listing.name + ", " + listing.address)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center justify-center rounded-full border border-slate-200 bg-white px-4 text-sm font-black text-slate-900 hover:border-cyan-300">Find on Maps</a> : null}

        {listing.slug === "the-compere-touch" && currentlyApproved ? <a
          href="#request-info"
          data-lead-business={listing.name}
          data-lead-business-slug={listing.slug}
          data-lead-category={section.title}
          data-track-event="lead_intent"
          data-track-category={section.title}
          data-track-business={listing.name}
          data-business-action="request_info_click"
          data-business-slug={listing.slug}
          data-business-name={listing.name}
          data-business-category={section.title}
          className="btn-press inline-flex min-h-10 w-full items-center justify-center rounded-full border border-slate-200 bg-white px-4 text-sm font-black text-slate-950 hover:border-cyan-300 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2"
        >
          Request Info
        </a> : null}
        </div>
      </div>
    </article>
  );
}

export default async function MiamiPage({ searchParams }: { searchParams: Promise<{view?: string}> }) {
  const { view } = await searchParams;
  const approvedPilotSlugs = await getCurrentlyApprovedPilotSlugs();
  const fullDirectory = view === "all";
  const listingSections = fullDirectory ? allListingSections : curatedListingSections;
  return (
    <main className="min-h-screen overflow-x-clip bg-[#f4f7fb] text-slate-950">
      <Suspense fallback={null}>
        <PilotPageTracker eventType="miami_page_view" neighborhood="Miami" />
      </Suspense>

      <Suspense fallback={null}>
        <PilotClickTracker />
      </Suspense>

      <Suspense fallback={null}>
        <BusinessActionTracker />
      </Suspense>

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
          <a href="/miami" className="flex items-center gap-3">
            <Image
              src="/Rider-Local-Guide-Logo.png"
              alt="Rider Local Guide"
              className="h-10 w-10 rounded-xl object-contain shadow-sm sm:h-12 sm:w-12 sm:rounded-2xl"
              width={48}
              height={48}
              priority
            />

            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.14em] text-cyan-700 sm:text-[11px] sm:tracking-[0.22em]">
                <span className="sm:hidden">Rider Local Guide</span>
                <span className="hidden sm:inline">Miami-Dade & Broward Rider Local Guide</span>
              </p>
              <p className="mt-1 hidden text-xs font-semibold text-slate-500 sm:block">
                Curated local discovery pilot
              </p>
            </div>
          </a>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <a
              href="/driver-survey"
              className="inline-flex rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-2 text-[10px] font-black text-cyan-900 hover:border-cyan-300 sm:px-3 sm:py-1.5 sm:text-xs"
            >
              <span className="sm:hidden">Survey</span>
              <span className="hidden sm:inline">Driver Survey</span>
            </a>

            <TrackingLink
              href="/business-pilot"
              event="header_business_link"
              className="rounded-full border border-slate-200 bg-white px-2.5 py-2 text-[10px] font-black text-slate-700 hover:border-cyan-300 hover:text-slate-950 sm:px-3 sm:py-1.5 sm:text-xs"
            >
              <span className="sm:hidden">Business</span>
              <span className="hidden sm:inline">For Businesses</span>
            </TrackingLink>
          </div>
        </div>
      </header>

      <section className="relative isolate flex min-h-[560px] items-end overflow-hidden bg-slate-950 sm:min-h-[760px] sm:items-center lg:min-h-[calc(100vh-73px)]">
        <MobileHeroBackground items={mobileHeroMedia} />
        <MiamiHeroGallery />

        <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-10 pt-32 sm:px-6 sm:py-24 lg:px-8 lg:py-32">
            <div className="max-w-3xl">
              <div className="hidden flex-wrap gap-2 sm:flex">
                {["Rider-initiated", "Curated", "Local picks", "No app needed"].map(
                  (badge) => (
                    <span
                      key={badge}
                      className="rounded-full border border-white/30 bg-slate-950/35 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-cyan-100 backdrop-blur-md"
                    >
                      {badge}
                    </span>
                  )
                )}
              </div>

              <h1 className="text-[2.05rem] font-black leading-[0.96] tracking-[-0.05em] text-white drop-shadow-2xl sm:mt-5 sm:text-6xl lg:text-7xl">
                Explore Miami-Dade & Broward while you ride.
              </h1>

              <p className="mt-3 max-w-2xl text-sm font-medium leading-6 text-white/85 drop-shadow-lg sm:mt-5 sm:text-xl sm:leading-7">
                Discover useful local businesses, experiences, and services across Miami-Dade and Broward County. Find places worth visiting, services worth knowing, and local businesses worth supporting—all while you ride.
              </p>

            </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-6"><p className="rounded-xl border border-cyan-200 bg-cyan-50 p-3 text-sm font-semibold text-slate-800">Independent listings are not pilot partners; special offers require approval. Check operating details with each business before visiting.</p><MiamiDiscoverySearch fullDirectory={fullDirectory} /></section>

      <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-sm font-semibold text-slate-700">{fullDirectory ? "Viewing all real, independent directory listings across both counties." : "A selective preview: a few useful places in each category, not a crowded catalog."}</p>
          <DirectoryViewLink fullDirectory={fullDirectory} className="inline-flex rounded-full bg-slate-950 px-4 py-2 text-xs font-black text-white hover:bg-slate-800">{fullDirectory ? "Back to curated picks" : "Explore the full directory"}</DirectoryViewLink>
        </div>
      </div>

      <section id="categories" className="scroll-mt-6">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="mb-5">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-700">
              Quick scan
            </p>

            <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">
              Browse by Category
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((category) => (
              <TrackingLink
                key={category.name}
                href={category.href}
                event="category_tap"
                category={category.name}
                className={`btn-press rounded-[1.5rem] border p-5 shadow-[0_14px_45px_-34px_rgba(15,23,42,0.65)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_55px_-36px_rgba(15,23,42,0.75)] focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2 ${category.accent}`}
              >
                <span className="block text-lg font-black">{category.name}</span>
                <span className="mt-1 block text-sm font-semibold opacity-80">
                  {category.description}
                </span>
              </TrackingLink>
            ))}
          </div>
        </div>
      </section>

      <section id="featured" className="scroll-mt-6">
        <div className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
          <div className="mb-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-700">
                Local picks
              </p>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                Miami Places to Explore
              </h2>
            </div>
            <p className="max-w-md text-sm font-medium leading-6 text-slate-500">
              Selected rider destinations and local services. Independent listings are not participating partners.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {featuredBusinesses.map((business) => (
              <FeaturedCard key={business.name} business={business} currentlyApproved={approvedPilotSlugs.has(business.slug)} />
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6 lg:px-8">
        <div className="rounded-[2rem] bg-gradient-to-br from-teal-900 to-slate-950 p-6 text-white shadow-xl sm:p-8">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-teal-200">
            Visiting Miami?
          </p>

          <h2 className="mt-3 text-2xl font-black">
            Find local places before the ride ends.
          </h2>

          <p className="mt-3 text-sm leading-6 text-teal-50/90">
            Find nearby food and attractions, plus specialized services that reach
            across Miami-Dade and Broward.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            {["Near destination", "1 hour free", "Family-friendly", "Late night"].map(
              (item) => (
                <span
                  key={item}
                  className="rounded-full bg-white/10 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/15"
                >
                  {item}
                </span>
              )
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
        <div className="mt-10 space-y-16">
          {listingSections.map((section) => (
            <section
              key={section.id}
              id={section.id}
              data-discovery-section
              className="scroll-mt-6"
            >
              <div className="mb-5 flex items-end justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-700">
                    {section.eyebrow}
                  </p>
                  <h2 className="mt-2 text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
                    {section.title}
                  </h2>
                </div>

                <TrackingLink
                  href="#categories"
                  event="back_to_categories"
                  category={section.title}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-black text-slate-700 hover:border-cyan-300 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2"
                >
                  Categories
                </TrackingLink>
              </div>

              <div
                className={`grid gap-6 md:grid-cols-2 ${
                  section.listings.length >= 3
                    ? "lg:grid-cols-3"
                    : "lg:grid-cols-2"
                }`}
              >
                {section.listings.map((listing) => (
                  <ListingCard
                    key={listing.name}
                    listing={listing}
                    section={section}
                    currentlyApproved={approvedPilotSlugs.has(listing.slug)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      <section className="mx-auto max-w-6xl px-4 pb-10 sm:px-6 lg:px-8">
        <div className="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-orange-600">
            Curated guide
          </p>

          <h2 className="mt-3 text-2xl font-black text-slate-950">
            Curated, not crowded.
          </h2>

          <p className="mt-3 text-sm leading-6 text-slate-600">
            Our first view highlights only a few businesses per category, with the full directory available when you want more options. Selection does not mean paid promotion or merchant endorsement.
          </p>
        </div>
      </section>

      <section
        id="request-info"
        className="mx-auto max-w-6xl px-4 pb-10 sm:px-6 lg:px-8"
      >
        <div className="rounded-[2rem] border border-slate-200 bg-slate-50 p-6 text-center shadow-sm sm:p-8">
          <h2 className="text-2xl font-black text-slate-950">
            Want to request info or join the pilot?
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            We will reach out with next steps for businesses and drivers.
          </p>
          <div className="mt-5">
            <a
              href="/business-pilot"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-slate-950 px-6 text-sm font-black text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:ring-offset-2"
            >
              Go to Business Pilot
            </a>
          </div>
        </div>
      </section>

      <Suspense fallback={null}>
        <LocalDiscoveryTracker leadTargets={leadTargets} />
      </Suspense>

      <footer className="pb-10 text-center text-xs leading-5 text-slate-500">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <p>
            Independent local discovery pilot. Not affiliated with Uber, Lyft, or any
            rideshare platform.
          </p>
          <p className="mt-2">
            Clicks, scans, and requests may be measured to help local businesses and
            participating drivers understand what riders find useful. We do not sell
            personal information.
          </p>
        </div>
      </footer>
    </main>
  );
}