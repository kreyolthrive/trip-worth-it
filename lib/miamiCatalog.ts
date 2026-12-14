// Publicly documented businesses, NOT merchants enrolled in the Rider Local Guide pilot.
// Official-source URLs and outreach status must be preserved until merchant approval.
/**
 * County-first pilot geography. A listing's physical base is distinct from the
 * area a mobile or regional provider actually serves.
 */
export const PILOT_COUNTIES = ["Miami-Dade", "Broward"] as const;
export type PilotCounty = typeof PILOT_COUNTIES[number];
export type ServiceReach = "local" | "countywide" | "statewide";
export type ListingType = "local_business" | "regional_provider" | "statewide_provider";

export type BusinessGeography = {
  city: string;
  county: PilotCounty;
  serviceReach: ServiceReach;
  serviceCounties: PilotCounty[];
  listingType: ListingType;
};
const countyGeography: Record<string, { city: string; county: PilotCounty }> = {
  "the-compere-touch": { city: "Miami", county: "Miami-Dade" },
  "versailles-restaurant": { city: "Miami", county: "Miami-Dade" },
  "sanguich-calle-ocho": { city: "Miami", county: "Miami-Dade" },
  "azucar-little-havana": { city: "Miami", county: "Miami-Dade" },
  "panther-coffee-wynwood": { city: "Miami", county: "Miami-Dade" },
  "olds-havana": { city: "Miami", county: "Miami-Dade" },
  "ball-and-chain-miami": { city: "Miami", county: "Miami-Dade" },
  "panther-coffee-coconut-grove": { city: "Miami", county: "Miami-Dade" },
  "wynwood-walls": { city: "Miami", county: "Miami-Dade" },
  "museum-of-miami": { city: "Miami", county: "Miami-Dade" },
  "downtown-miami-souvenirs": { city: "Miami", county: "Miami-Dade" },
  "books-books-coral-gables": { city: "Coral Gables", county: "Miami-Dade" },
  "miami-culinary-tours": { city: "Miami Beach", county: "Miami-Dade" },
  "food-tours-in-miami": { city: "Miami Beach", county: "Miami-Dade" },
  "chateau-bloom": { city: "Coral Gables", county: "Miami-Dade" },
  "coral-gables-florist-designed-by-rick": { city: "Coral Gables", county: "Miami-Dade" },
  "leader-service": { city: "Miami", county: "Miami-Dade" },
  "coast-boutique": { city: "Lauderdale-by-the-Sea", county: "Broward" },
  "riverfront-gondola-tours": { city: "Fort Lauderdale", county: "Broward" },
  "broward-locksmith-inc": { city: "Broward County", county: "Broward" },
  "fixed-finery-permanent-jewelry": { city: "Plantation", county: "Broward" },
  "maggies-favorite": { city: "Oakland Park", county: "Broward" },
  "matthews-jewelers": { city: "Plantation", county: "Broward" },
  "calusa-coffee-roasters": { city: "Oakland Park", county: "Broward" },
  "south-florida-food-tour": { city: "Hallandale Beach", county: "Broward" },
  "vizcaya-museum-gardens": { city: "Miami", county: "Miami-Dade" },
  "perez-art-museum-miami": { city: "Miami", county: "Miami-Dade" },
};
const declaredRegionalService: Record<string, PilotCounty[]> = {
  // Only claim multiple served counties when the business publishes that reach.
  "the-compere-touch": ["Miami-Dade", "Broward"],
  "broward-locksmith-inc": ["Broward"],
};

export type MiamiBusiness = BusinessGeography & {
  slug: string; name: string; category: string; description: string;
  href: string; sourceUrl: string; address?: string; phone?: string;
  imageUrl?: string; hoverImageUrl?: string; logoUrl?: string;
  imageAlt?: string; offer?: string; cta: string;
  pilotStatus: "participating" | "unclaimed" | "sponsored";
  /** A rider destination can be valuable without being a suitable merchant recruitment target. */
  directoryRole?: "landmark" | "local";
};
const catalogSource: Omit<MiamiBusiness, keyof BusinessGeography>[] = [
  { slug:"the-compere-touch",name:"The Compere Touch",category:"Care & Recovery",description:"RN-led concierge nursing and nonclinical family support across Miami-Dade and Broward. Contact the business to discuss availability and service scope.",href:"https://thecomperetouch.com",sourceUrl:"https://thecomperetouch.com",imageUrl:"/Thecomperetouch-4-trip-worth-it.png",hoverImageUrl:"/Recovery1-trip-worth-it.png",logoUrl:"/compere-touch-concierge-logo.png",imageAlt:"The Compere Touch concierge services",offer:"Learn about available care and concierge services.",cta:"Visit Website",pilotStatus:"participating" },
  {slug:"versailles-restaurant",directoryRole:"landmark",name:"Versailles Restaurant",category:"Food & Restaurants",description:"Landmark Cuban restaurant and bakery on Calle Ocho, with a popular walk-up coffee window.",address:"3555 SW 8th St, Miami, FL 33135",phone:"305-444-0240",href:"https://www.versaillesrestaurant.com/",sourceUrl:"https://www.versaillesrestaurant.com/contact",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"sanguich-calle-ocho",name:"Sanguich de Miami — Calle Ocho",category:"Food & Restaurants",description:"Cuban sandwiches, shakes and coffee on SW 8th Street.",address:"2057 SW 8th St, Miami, FL 33135",phone:"305-539-0969",href:"https://sanguich.com/locations/",sourceUrl:"https://sanguich.com/locations/",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"azucar-little-havana",name:"Azucar Ice Cream Company",category:"Food & Restaurants",description:"Cuban-inspired artisan ice cream and sorbet in Little Havana.",address:"1503 SW 8th St, Miami, FL 33135",phone:"305-381-0369",href:"https://www.azucaricecream.com/",sourceUrl:"https://www.azucaricecream.com/",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"panther-coffee-wynwood",name:"Panther Coffee — Wynwood",category:"Food & Restaurants",description:"Specialty coffee and small-batch roasting in Wynwood.",address:"2390 NW 2nd Ave, Miami, FL 33127",phone:"305-677-3952",href:"https://panthercoffee.com/pages/retail-store-locations",sourceUrl:"https://panthercoffee.com/pages/retail-store-locations",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"olds-havana",name:"Old's Havana Cuban Bar & Cocina",category:"Food & Restaurants",description:"Cuban cooking and live music in the heart of Little Havana.",address:"1442 SW 8th St, Miami, FL 33135",phone:"786-518-2196",href:"https://www.oldshavana.com/",sourceUrl:"https://www.oldshavana.com/",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"ball-and-chain-miami",name:"Ball & Chain",category:"Food & Restaurants",description:"Historic Little Havana destination offering food, live music and dancing.",address:"1513 SW 8th St, Miami, FL 33135",phone:"305-643-7820",href:"https://ballandchainmiami.com/",sourceUrl:"https://ballandchainmiami.com/",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"panther-coffee-coconut-grove",name:"Panther Coffee — Coconut Grove",category:"Food & Restaurants",description:"Neighborhood specialty coffee on Main Highway in Coconut Grove.",address:"3407 Main Hwy, Miami, FL 33133",href:"https://panthercoffee.com/pages/retail-store-locations",sourceUrl:"https://panthercoffee.com/pages/retail-store-locations",cta:"Visit Website",pilotStatus:"unclaimed"},
  {slug:"wynwood-walls",directoryRole:"landmark",name:"Wynwood Walls",category:"Events / Attractions",description:"Outdoor street-art museum and murals in Miami's Wynwood Arts District. Check current admission and hours on the official site.",address:"2516 NW 2nd Ave, Miami, FL 33127",phone:"305-576-3334",href:"https://thewynwoodwalls.com/info",sourceUrl:"https://thewynwoodwalls.com/info",cta:"Plan Visit",pilotStatus:"unclaimed"},
  {slug:"museum-of-miami",directoryRole:"landmark",name:"Museum of Miami",category:"Events / Attractions",description:"Miami history, exhibitions and cultural programs. Check current hours and admission before visiting.",address:"101 W Flagler St, Miami, FL 33130",phone:"305-375-1492",href:"https://museumofmiami.org/",sourceUrl:"https://museumofmiami.org/",cta:"Visit Website",pilotStatus:"unclaimed"},
  {"slug":"downtown-miami-souvenirs","name":"Downtown Miami Souvenirs","category":"Shopping & Local Finds","description":"Souvenirs and Miami-themed gifts.","address":"260 E Flagler St, Miami, FL 33131","phone":"305-372-0505","href":"https://www.downtown-miami-souvenirs.com/","sourceUrl":"https://www.downtown-miami-souvenirs.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"books-books-coral-gables","name":"Books & Books — Coral Gables","category":"Shopping & Local Finds","description":"Independent bookstore, cafe, and author events.","address":"265 Aragon Ave, Coral Gables, FL 33134","phone":"305-442-4408","href":"https://www.booksandbooks.com/contact-us/","sourceUrl":"https://www.booksandbooks.com/contact-us/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"miami-culinary-tours","name":"Miami Culinary Tours","category":"Events / Attractions","description":"Guided Miami food and cultural tours; check exact meeting points.","address":"1000 5th St #200, Miami Beach, FL 33139","phone":"303-578-6877","href":"https://www.miamiculinarytours.com/","sourceUrl":"https://www.miamiculinarytours.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"food-tours-in-miami","name":"Food Tours in Miami","category":"Events / Attractions","description":"Guided culinary experiences in Miami; confirm meeting point and tour schedule.","address":"1680 Michigan Ave, Suite 700, Miami Beach, FL 33139","phone":"305-537-8531","href":"https://foodtoursinmiami.com/","sourceUrl":"https://foodtoursinmiami.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"chateau-bloom","name":"Chateau Bloom","category":"Shopping & Local Finds","description":"Flowers, gift arrangements and local pickup.","address":"3011 Ponce de Leon Blvd, Kiosk #1, Coral Gables, FL 33134","phone":"786-224-4845","href":"https://www.chateau-bloom.com/","sourceUrl":"https://www.chateau-bloom.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"coral-gables-florist-designed-by-rick","name":"Coral Gables Florist Designed by Rick","category":"Shopping & Local Finds","description":"Florist offering bouquets, local delivery and event arrangements.","address":"1825 Ponce de Leon Blvd, Coral Gables, FL 33134","phone":"305-663-0272","href":"https://www.coralgablesflorist.com/","sourceUrl":"https://www.coralgablesflorist.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"leader-service","name":"Leader Service","category":"Auto / Mechanic","description":"Miami automotive repair including European and imported cars.","address":"1700 Coral Way, Miami, FL 33145","phone":"305-858-1020","href":"https://www.leaderservicemiami.com/","sourceUrl":"https://www.leaderservicemiami.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"coast-boutique","name":"Coast Boutique","category":"Shopping & Local Finds","description":"Coastal gifts, local art and boutique finds.","address":"4404 N Ocean Dr, Lauderdale-by-the-Sea, FL 33308","phone":"954-909-2200","href":"https://shopcoastboutique.com/","sourceUrl":"https://shopcoastboutique.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"riverfront-gondola-tours","name":"Riverfront Gondola Tours","category":"Events / Attractions","description":"Sightseeing by electric gondola; confirm reservations and boarding point.","address":"1200 E Las Olas Blvd, Fort Lauderdale, FL 33301","phone":"954-616-7699","href":"https://riverfrontgondolatours.com/","sourceUrl":"https://riverfrontgondolatours.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"broward-locksmith-inc","name":"Broward Locksmith Inc.","category":"Auto / Mechanic","description":"Automotive locksmith and vehicle-key services in Broward County; confirm dispatch availability.","address":"Broward County service area","phone":"954-299-5900","href":"https://www.browardlocksmithinc.com/","sourceUrl":"https://www.browardlocksmithinc.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"fixed-finery-permanent-jewelry","name":"Fixed Finery Permanent Jewelry","category":"Shopping & Local Finds","description":"Permanent jewelry, pop-ups and appointments; confirm current studio location.","address":"Plantation / South Florida service area (studio location unconfirmed)","phone":"754-364-5747","href":"https://www.fixedfinery.com/","sourceUrl":"https://www.fixedfinery.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"maggies-favorite","name":"Maggie's Favorite","category":"Food & Restaurants","description":"Oakland Park bakery, cakes and catering.","address":"830 E Oakland Park Blvd, Suite 101, Oakland Park, FL 33334","phone":"954-282-1190","href":"https://maggiesfavorite.com/","sourceUrl":"https://maggiesfavorite.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"matthews-jewelers","name":"Matthew's Jewelers","category":"Shopping & Local Finds","description":"Jewelry, bridal and custom designs.","address":"157 N Nob Hill Rd, Plantation, FL 33324","phone":"954-424-2120","href":"https://www.matthewsjewelers.com/","sourceUrl":"https://www.matthewsjewelers.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"calusa-coffee-roasters","name":"Calusa Coffee Roasters","category":"Food & Restaurants","description":"Specialty coffee and small-batch roasting in Oakland Park.","address":"161 E Commercial Blvd, Oakland Park, FL 33334","phone":"954-449-4377","href":"https://calusacr.com/","sourceUrl":"https://calusacr.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"south-florida-food-tour","name":"South Florida Food Tour","category":"Events / Attractions","description":"Food and cultural tours in South Florida; confirm current dates and departure points.","address":"702 NE 27th Ave, Hallandale Beach, FL 33009","phone":"954-817-9163","href":"https://southfloridafoodtour.com/","sourceUrl":"https://southfloridafoodtour.com/","cta":"Visit Website","pilotStatus":"unclaimed"},
  {"slug":"vizcaya-museum-gardens","name":"Vizcaya Museum and Gardens","category":"Events / Attractions","description":"Historic waterfront estate, gardens and cultural experiences near Coconut Grove. Confirm hours and tickets on the official site.","address":"3251 S Miami Ave, Miami, FL 33129","phone":"305-250-9133","href":"https://vizcaya.org/vizcaya-visitor/","sourceUrl":"https://vizcaya.org/vizcaya-visitor/","cta":"Plan Visit","pilotStatus":"unclaimed","directoryRole":"landmark"},
  {"slug":"perez-art-museum-miami","name":"Pérez Art Museum Miami","category":"Events / Attractions","description":"Contemporary art museum on Biscayne Bay with exhibitions and tours. Confirm current admissions and hours.","address":"1103 Biscayne Blvd, Miami, FL 33132","phone":"305-375-3000","href":"https://www.pamm.org/en/visit/","sourceUrl":"https://www.pamm.org/en/visit/","cta":"Plan Visit","pilotStatus":"unclaimed","directoryRole":"landmark"},
];
export const miamiPublicCatalog: MiamiBusiness[] = catalogSource.map((business) => {
  const location = countyGeography[business.slug];
  if (!location) throw new Error("Missing approved pilot geography for " + business.slug);
  const servedCounties = declaredRegionalService[business.slug];
  const regional = Array.isArray(servedCounties);
  return {
    ...business,
    city: location.city,
    county: location.county,
    serviceReach: regional ? "countywide" : "local",
    serviceCounties: regional ? servedCounties : [location.county],
    listingType: regional ? "regional_provider" : "local_business",
  };
});
export const CORE_CATEGORIES = [
  "Food & Restaurants", "Beauty / Barber", "Auto / Mechanic",
  "Tax / Legal", "Care & Recovery", "Events / Attractions",
] as const;
const allowedCategories = [...CORE_CATEGORIES, "Shopping & Local Finds"] as const;
export function getMiamiCatalogSections(businesses: MiamiBusiness[] = miamiPublicCatalog) {
  return allowedCategories.map((title) => ({
    id: title === "Food & Restaurants" ? "food-restaurants" : title === "Beauty / Barber" ? "beauty-barber" : title === "Auto / Mechanic" ? "auto-mechanic" : title === "Tax / Legal" ? "tax-legal" : title === "Care & Recovery" ? "care-recovery" : title === "Shopping & Local Finds" ? "shopping-local-finds" : "events-attractions",
    title, eyebrow: title === "Food & Restaurants" ? "Eat nearby" : title === "Auto / Mechanic" ? "Vehicle help" : title === "Care & Recovery" ? "Family and recovery help" : title === "Shopping & Local Finds" ? "Browse local shops" : "Explore Miami",
    listings: businesses.filter((business) => business.category === title)
  })).filter((section) => section.listings.length > 0);
}
export function isPilotPartner(business: Pick<MiamiBusiness, "pilotStatus">) {
  return business.pilotStatus === "participating";
}

/** High-visibility destinations are useful to riders but excluded from premium pilot prospecting. */
export function getPilotProspectCandidates(businesses: MiamiBusiness[] = miamiPublicCatalog) {
  return businesses.filter((business) => business.pilotStatus === "unclaimed" && business.directoryRole !== "landmark");
}

/** County filters include a business's declared service area, not only its base. */
export function listBusinessesServingCounty(county: PilotCounty, businesses = miamiPublicCatalog) {
  return businesses.filter((business) => business.serviceCounties.includes(county));
}

/**
 * Florida-wide support is modeled, but publication is deliberately deferred
 * until the business's actual statewide coverage is verified and approved.
 */
export function isEligibleForPilotPublication(business: MiamiBusiness) {
  return business.serviceReach !== "statewide" &&
    business.serviceCounties.length > 0 &&
    business.serviceCounties.every((county) => PILOT_COUNTIES.includes(county));
}

/** Public status is explicit; sponsorship must never be inferred from appearance. */
export function getPublicListingStatus(business: Pick<MiamiBusiness, "pilotStatus">) {
  if (business.pilotStatus === "participating") return "Pilot participant";
  if (business.pilotStatus === "sponsored") return "Sponsored placement";
  return "Independent listing · not a pilot partner";
}
