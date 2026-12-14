// Publicly documented businesses, NOT merchants enrolled in the Rider Local Guide pilot.
// Official-source URLs and outreach status must be preserved until merchant approval.
export type MiamiBusiness = {
  slug: string; name: string; category: string; description: string;
  href: string; sourceUrl: string; address?: string; phone?: string;
  imageUrl?: string; hoverImageUrl?: string; logoUrl?: string;
  imageAlt?: string; offer?: string; cta: string;
  pilotStatus: "participating" | "unclaimed";
};
export const miamiPublicCatalog: MiamiBusiness[] = [
  { slug:"the-compere-touch",name:"The Compere Touch",category:"Care & Recovery",description:"RN-led concierge nursing and nonclinical family support across Miami-Dade and Broward. Contact the business to discuss availability and service scope.",href:"https://thecomperetouch.com",sourceUrl:"https://thecomperetouch.com",imageUrl:"/Thecomperetouch-4-trip-worth-it.png",hoverImageUrl:"/Recovery1-trip-worth-it.png",logoUrl:"/compere-touch-concierge-logo.png",imageAlt:"The Compere Touch concierge services",offer:"Learn about available care and concierge services.",cta:"Visit Website",pilotStatus:"participating" },
  {slug:"versailles-restaurant",name:"Versailles Restaurant",category:"Food & Restaurants",description:"Landmark Cuban restaurant and bakery on Calle Ocho, with a popular walk-up coffee window.",address:"3555 SW 8th St, Miami, FL 33135",phone:"305-444-0240",href:"https://www.versaillesrestaurant.com/",sourceUrl:"https://www.versaillesrestaurant.com/contact",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"sanguich-calle-ocho",name:"Sanguich de Miami — Calle Ocho",category:"Food & Restaurants",description:"Cuban sandwiches, shakes and coffee on SW 8th Street.",address:"2057 SW 8th St, Miami, FL 33135",phone:"305-539-0969",href:"https://sanguich.com/locations/",sourceUrl:"https://sanguich.com/locations/",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"azucar-little-havana",name:"Azucar Ice Cream Company",category:"Food & Restaurants",description:"Cuban-inspired artisan ice cream and sorbet in Little Havana.",address:"1503 SW 8th St, Miami, FL 33135",phone:"305-381-0369",href:"https://www.azucaricecream.com/",sourceUrl:"https://www.azucaricecream.com/",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"panther-coffee-wynwood",name:"Panther Coffee — Wynwood",category:"Food & Restaurants",description:"Specialty coffee and small-batch roasting in Wynwood.",address:"2390 NW 2nd Ave, Miami, FL 33127",phone:"305-677-3952",href:"https://panthercoffee.com/pages/retail-store-locations",sourceUrl:"https://panthercoffee.com/pages/retail-store-locations",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"olds-havana",name:"Old's Havana Cuban Bar & Cocina",category:"Food & Restaurants",description:"Cuban cooking and live music in the heart of Little Havana.",address:"1442 SW 8th St, Miami, FL 33135",phone:"786-518-2196",href:"https://www.oldshavana.com/",sourceUrl:"https://www.oldshavana.com/",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"ball-and-chain-miami",name:"Ball & Chain",category:"Food & Restaurants",description:"Historic Little Havana destination offering food, live music and dancing.",address:"1513 SW 8th St, Miami, FL 33135",phone:"305-643-7820",href:"https://ballandchainmiami.com/",sourceUrl:"https://ballandchainmiami.com/",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"panther-coffee-coconut-grove",name:"Panther Coffee — Coconut Grove",category:"Food & Restaurants",description:"Neighborhood specialty coffee on Main Highway in Coconut Grove.",address:"3407 Main Hwy, Miami, FL 33133",href:"https://panthercoffee.com/pages/retail-store-locations",sourceUrl:"https://panthercoffee.com/pages/retail-store-locations",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"wynwood-walls",name:"Wynwood Walls",category:"Events / Attractions",description:"Outdoor street-art museum and murals in Miami's Wynwood Arts District. Check current admission and hours on the official site.",address:"2516 NW 2nd Ave, Miami, FL 33127",phone:"305-576-3334",href:"https://thewynwoodwalls.com/info",sourceUrl:"https://thewynwoodwalls.com/info",cta:"Plan Visit",pilotStatus:"unclaimed"},
  {slug:"historymiami-museum",name:"HistoryMiami Museum",category:"Events / Attractions",description:"Museum of Miami and South Florida history, exhibitions and cultural programs. Confirm current name, opening details and admission before visiting.",address:"101 W Flagler St, Miami, FL 33130",phone:"305-375-1492",href:"https://historymiami.org/",sourceUrl:"https://historymiami.org/",cta:"Visit Website",pilotStatus:"unclaimed"}
];
const allowedCategories = ["Food & Restaurants","Care & Recovery","Events / Attractions"] as const;
export function getMiamiCatalogSections(businesses: MiamiBusiness[] = miamiPublicCatalog) {
  return allowedCategories.map((title) => ({
    id: title === "Food & Restaurants" ? "food-restaurants" : title === "Care & Recovery" ? "care-recovery" : "events-attractions",
    title, eyebrow: title === "Food & Restaurants" ? "Eat nearby" : title === "Care & Recovery" ? "Family and recovery help" : "Explore Miami",
    listings: businesses.filter((business) => business.category === title)
  })).filter((section) => section.listings.length > 0);
}
export function isPilotPartner(business: Pick<MiamiBusiness, "pilotStatus">) {
  return business.pilotStatus === "participating";
}
