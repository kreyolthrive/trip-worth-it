import { getCuratedCatalog } from "@/lib/curatedCatalog";
import { getCurrentlyApprovedPilotSlugs } from "@/lib/rlgPublicationServer";
import RideDiscoveryExperience from "@/components/RideDiscoveryExperience";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your Ride. Your Next Discovery. | Rider Local Guide",
  description: "Explore a small selection of independent local places across Miami-Dade and Broward, chosen by mood and area. No app download required.",
  robots: { index: false, follow: false },
};

export default async function DiscoverPage() {
  // A catalog entry is not evidence of a paid placement or merchant agreement.
  // Only the server-side publication review is authorized to label a participant.
  const approved = await getCurrentlyApprovedPilotSlugs();
  const picks = getCuratedCatalog()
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

  return <RideDiscoveryExperience places={picks} />;
}
