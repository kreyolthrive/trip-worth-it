# Hidden Gems — research and editorial qualification (pilot v0.1)

**Research started:** December 25, 2026. **Geography:** Miami-Dade and Broward. **Publication:** NO automatic promotion from research to rider guide. **Status:** all records in `candidates-2026-12-25.csv` are unapproved research leads only; business detail, safety, visibility and hospitality must be independently verified.

## Why we curate

Rider Local Guide helps people discover quality independent businesses and experiences they may overlook. Premium describes craft, hospitality, authenticity, and attention to detail—not price. Editorial selection is independent of paid placements, merchant fees, driver rewards, and Google rating rank.

## Mandatory acceptance gates before scoring

1. Identifiable legitimate business, verified current operating location and actual service/product offering.
2. Independent or genuinely locally operated status verified; chain or highly marketed tourist attraction must not dominate Hidden Gems.
3. At least two source types where possible: business-owned primary site/owner interview plus independent quality evidence. Check current status and safety/health/regulatory records when relevant; do not represent a license status as current based solely on an expired search result.
4. Clear distinctive reason to visit, neighborhood relevance, and real passenger utility. Recording of stories, photos, special offers and brand assets requires permission/rights as appropriate.
5. Investigate relative discoverability through location count, local search competition, Google and Yelp review volume, social footprint, earned media, marketing spend **only if voluntarily confirmed**. Absence of a strong website is not proof of a limited marketing budget.
6. Human editorial review and publication authorization. **Commercial payment cannot improve the score or override rejection.**

## Provisional scoring model — proposal, not validated benchmark

| Dimension | Weight | What would count as evidence |
| --- | ---: | --- |
| Product and service quality | 30 | Repeated specific product/service evidence and independent experience verification |
| Limited market visibility | 25 | Relative review count and discovery footprint compared with like businesses in same local area |
| Uniqueness and authenticity | 20 | Distinctive products, craft, local culture, owner-led story corroboration |
| Customer experience | 15 | Recent, specific feedback for hospitality, accessibility, responsiveness, accurate hours |
| Relevance to riders | 10 | Approachable location, safe practical visiting, clear point of interest in pilot county |

Normalize each dimension to 0–100, then calculate `round(0.30*quality + 0.25*visibility + 0.20*uniqueness + 0.15*experience + 0.10*rider_fit)` **only after** all five dimensions have evidenced review. A score of **75/100** is a provisional review threshold, never automatic approval. Candidates lacking evidence remain `research_candidate` with blank scores; never assign optimistic zeros or manufactured rankings.

## Source-checked early research examples

These facts are source-based business discovery only, **not** quality recommendations or partnership claims:

- **Pates Plus Bakery**, 11638 NE 2nd Ave, North Miami area, Miami-Dade: official contact information confirms bakery and physical address. <https://patesplusbakery.com/policies/contact-information>. Ownership, service quality, visibility relative to peers and current merchant interest remain unverified.
- **La Paix Bakery**, 6035 Miramar Pkwy, Miramar, Broward: official site claims family ownership and Haitian baking, and separately advertises a Miami Shores location. More than one location may affect the visibility score and "hidden" assessment; do not presume it needs exposure. <https://www.lapaixbakery.com/about> and <https://www.lapaixbakery.com/contact>.
- **Atelier Newday**, 991 E Oakland Park Blvd Suite A, Oakland Park, Broward: owner Damla Yenigun describes hands-on pottery painting and artistic workshops; website provides current location and activity types. <https://anewdaypottery.com/pages/contact> and <https://anewdaypottery.com/>.
- **Founey Caribbean Bar & Grill**, 6252 Pembroke Rd, Miramar, Broward: business site describes chef-owner Founey Thys and Haitian food. <https://founeycaribbeanbarandgrill.com/>. Florida state registration appears active, but public food-service inspection records found in July 2026 required follow-up; ensure current licensing and inspection outcome before quality approval. Do not characterize the business as compliant or unsafe without reviewing current status: <https://search.sunbiz.org/> and <https://www.myfloridalicense.com/>.
- Other candidates in CSV currently need corroborated location, independently evidenced quality, owner-status and relative visibility checks. Missing source URL means evidence is incomplete; don't infer verified status from CSV presence.

## Research workflow, not launch claims

- Stage A: collect 100 leads across both counties; favor North Miami, Little Haiti, Hialeah, Homestead, Miami Gardens, Miramar, Lauderhill, Oakland Park, Plantation and Hollywood.
- Stage B: verify location/service/ownership and compile evidence for quality, visibility, uniqueness and experience; remove duplicates and out-of-scope chains.
- Stage C: perform human editorial score and audit before selecting up to 40 **qualified** entries (balanced by county and segment only where quality supports it).
- Stage D: optionally invite qualified business owners to confirm stories, opt in to featured experiences and separately discuss pilot partnerships. Do not promise traffic or revenue.
- Stage E: only after publication permission/accuracy review, move to rider-facing curated discovery. Paid sponsorship is separate and explicitly labeled.

## Proposed first-cohort measures

Driver field feedback on whether a place is genuinely new and compelling; passenger voluntary selection by mood and neighborhood; verified outbound click as attention only (not a sale); accurate business contact links; owner satisfaction. Never capture private rideshare trip data, rider identity or payment details, and no driver reward based on scans or clicks.

**Engineering/release note:** the existing production security blockers (privileged financial grants, default ACLs, real operator Auth and CI) remain. This research does not change the `miamiPublicCatalog`, `getCuratedCatalog`, partner approval, QA placement issuance, or production deployment.
