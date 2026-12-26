import {dailyDiscoveryRotation} from "@/lib/rlgDiscoveryRotationServer";
import { getCuratedCatalog } from "@/lib/curatedCatalog";
import { getCurrentlyApprovedPilotSlugs } from "@/lib/rlgPublicationServer";
import RideDiscoveryExperience from "@/components/RideDiscoveryExperience";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { feedbackConfig } from "@/lib/rlgFeedbackAuthority";
import { PLACEMENT_COOKIE } from "@/lib/rlgPlacementServer";
import { passengerDiscoveryPreview } from "@/lib/rlgPassengerEntry";
import { approvedFoundingCandidates, foundingCollectionEnabled, toFoundingDiscoveryPlace } from "@/lib/rlgFoundingCollection";
import type { DiscoveryPlace } from "@/lib/rlgRideDiscovery";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Great businesses deserve to be discovered | Rider Local Guide",
  description: "Explore a small selection of independent local places across Miami-Dade and Broward, chosen by mood and area. No app download required.",
  robots: { index: false, follow: false },
};

export default async function DiscoverPage() {
  // A catalog entry is not evidence of a paid placement or merchant agreement.
  // Only the server-side publication review is authorized to label a participant.
  const foundingEnabled = foundingCollectionEnabled(process.env.RLG_ENVIRONMENT, process.env.VERCEL_ENV);
  // Public browsing is credential-free and never implies pilot participation.
  const approved = foundingEnabled ? await getCurrentlyApprovedPilotSlugs() : new Set<string>();
  const picks: DiscoveryPlace[] = getCuratedCatalog()
    .filter((place) => place.directoryRole !== "landmark")
    .filter((place) => place.serviceReach !== "statewide")
    .map((place) => ({
      slug: place.slug,
      name: place.name,
      description: place.description,
      category: place.category,
      city: place.city,
      county: place.county,
      imageUrl: place.imageUrl ?? null,
      imageAlt: place.imageAlt ?? place.name,
      partnerApproved: approved.has(place.slug),
    }));

  // Only insert current approved candidates, and keep new founding content
  // restricted to the isolated preview until pilot release authorization.
  const founding = foundingEnabled
    ? approvedFoundingCandidates(approved).map(toFoundingDiscoveryPlace) : [];
  const bySlug = new Map(picks.map((place) => [place.slug, place]));
  for (const place of founding) bySlug.set(place.slug, { ...bySlug.get(place.slug), ...place });
  const feedbackEnabled = !!feedbackConfig(process.env) && (await cookies()).has(PLACEMENT_COOKIE);
  return <RideDiscoveryExperience rotation={dailyDiscoveryRotation()} places={[...bySlug.values()]} feedbackEnabled={feedbackEnabled} surveyPreviewEnabled={passengerDiscoveryPreview(process.env.RLG_ENVIRONMENT, process.env.VERCEL_ENV)} />;
}


