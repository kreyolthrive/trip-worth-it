import type { DiscoveryPlace } from "./rlgRideDiscovery";

type FoundingCandidate = Omit<DiscoveryPlace, "partnerApproved" | "foundingCollection" | "imageUrl" | "imageAlt"> & {
  href: string;
  sourceUrl: string;
  whyDiscover: string;
  businessStory?: string;
};

/** Editorial shortlist only. Public research is not merchant consent or approval.
 * Never send unapproved candidate records to the passenger client.
 * Canonical slugs must be matched to the current server-side publication view.
 */
export const FOUNDING_CANDIDATES: readonly FoundingCandidate[] = [
  { slug:"foxy-studio", name:"Foxy Studio", category:"Creative Experiences", city:"North Miami", county:"Miami-Dade", description:"Beginner-friendly pottery and tufting classes. Check session availability before visiting.", whyDiscover:"Make a handmade object rather than just browse a shop.", href:"https://classpass.com/studios/foxy-studio-north-miami", sourceUrl:"https://classpass.com/studios/foxy-studio-north-miami" },
  { slug:"paint-the-grain-studio", name:"Paint the Grain Studio", category:"Creative Experiences", city:"Davie", county:"Broward", description:"Hands-on DIY art, craft and creative workshops.", whyDiscover:"Create something personal in a locally operated studio.", href:"https://www.paintthegrainstudio.com/", sourceUrl:"https://www.paintthegrainstudio.com/pages/about" },
  { slug:"flame-by-daryed", name:"Flame by Daryed", category:"Artisan & Boutique", city:"North Miami", county:"Miami-Dade", description:"Handcrafted candle bouquets, candles and gift creations.", whyDiscover:"Explore handcrafted pieces and distinctive candles from a local maker.", businessStory:"The business describes itself as a family-owned venture started by a mother and son.", href:"https://www.flamebydaryed.com/", sourceUrl:"https://www.flamebydaryed.com/about" },
  { slug:"coast-boutique", name:"Coast Boutique", category:"Artisan & Boutique", city:"Lauderdale-by-the-Sea", county:"Broward", description:"Coastal jewelry, art, gifts and distinctive boutique finds.", whyDiscover:"Discover coastal-inspired work and products selected from local makers.", businessStory:"The shop describes itself as family-run since 2014.", href:"https://shopcoastboutique.com/", sourceUrl:"https://shopcoastboutique.com/visit" },
  { slug:"found-sound-records", name:"Found Sound Records", category:"Books, Music & Culture", city:"North Miami", county:"Miami-Dade", description:"Independent record store specializing in vinyl discovery, buying and selling.", whyDiscover:"Browse music in the North Miami arts district and discover records you might have missed.", href:"https://found-sound-records.com/visit", sourceUrl:"https://found-sound-records.com/visit" },
  { slug:"old-florida-book-shop", name:"Old Florida Book Shop", category:"Books, Music & Culture", city:"Fort Lauderdale", county:"Broward", description:"Rare and antiquarian books, maps and collectibles; contact the shop before visiting.", whyDiscover:"Explore unusual books and historical objects beyond a conventional bookstore.", href:"https://ilab.org/affiliate/florida-book-shop", sourceUrl:"https://ilab.org/affiliate/florida-book-shop" },
  { slug:"royal-trends-natural-hair-salon", name:"Royal Trends Natural Hair Salon", category:"Beauty & Self-Care", city:"Miramar", county:"Broward", description:"Natural and relaxed hair services by appointment. Confirm service and appointment availability.", whyDiscover:"Explore personalized natural hair care and styling.", href:"https://royaltrends.glossgenius.com/", sourceUrl:"https://royaltrends.glossgenius.com/about" },
  { slug:"the-skin-parlor", name:"The Skin Parlor", category:"Beauty & Self-Care", city:"Miramar", county:"Broward", description:"Personalized facial and botanical skincare experiences; book before visiting.", whyDiscover:"Discover a boutique approach to skincare and self-care.", href:"https://www.theskinparlor.com/", sourceUrl:"https://www.theskinparlor.com/" },
  { slug:"decolores-flowers-and-gifts", name:"Decolores Flowers and Gifts", category:"Specialty Gifts", city:"Cutler Bay", county:"Miami-Dade", description:"Personalized flower arrangements and gifts; confirm pickup or delivery.", whyDiscover:"Find a thoughtful handmade floral arrangement for a personal occasion.", href:"https://decoloresflowersandgifts.com/", sourceUrl:"https://decoloresflowersandgifts.com/about-us/" },
  { slug:"designs-by-darenda", name:"Designs by Darenda", category:"Specialty Gifts", city:"Homestead", county:"Miami-Dade", description:"Custom floral designs and arrangements.", whyDiscover:"Explore a local florist for a distinctive gift or event arrangement.", href:"https://www.designsbydarenda.com/", sourceUrl:"https://www.designsbydarenda.com/" },
  { slug:"biscayne-bay-paddleboards-kayaks", name:"Biscayne Bay Paddleboards & Kayaks", category:"Nature & Adventure", city:"Miami Beach", county:"Miami-Dade", description:"Paddling rentals and guided experiences; confirm booking and launch details.", whyDiscover:"Experience the bay from the water with a local operator.", href:"https://www.biscaynepaddle.com/", sourceUrl:"https://www.biscaynepaddle.com/" },
  { slug:"salty-soul-adventures", name:"Salty Soul Adventures", category:"Nature & Adventure", city:"Hollywood / Dania Beach", county:"Broward", description:"Guided nature and kayak outings in South Florida; meeting points vary by tour.", whyDiscover:"Combine outdoor adventure with education about local ecosystems.", href:"https://www.saltysouladventures.com/", sourceUrl:"https://www.saltysouladventures.com/" },
];

/** Pure fail-closed intersection; callers supply the current server-authorized set. */
export function approvedFoundingCandidates(approved: ReadonlySet<string>): FoundingCandidate[] {
  return FOUNDING_CANDIDATES.filter((candidate) => approved.has(candidate.slug));
}

export function isFoundingCandidate(slug: string): boolean {
  return FOUNDING_CANDIDATES.some((candidate) => candidate.slug === slug);
}

/** Preview only until a real pilot release is authorized. */
export function foundingCollectionEnabled(environment: string | undefined, vercelEnvironment: string | undefined): boolean {
  return environment === "preview" && vercelEnvironment !== "production";
}

export function toFoundingDiscoveryPlace(candidate: FoundingCandidate): DiscoveryPlace {
  const { slug, name, category, city, county, description, whyDiscover, businessStory } = candidate;
  return { slug, name, category, city, county, description, whyDiscover, businessStory,
    imageUrl:null, imageAlt:name, partnerApproved:true, foundingCollection:true };
}
