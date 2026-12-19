# Rider Local Guide — Controlled Driver QR Pilot (RECRUITMENT PREP ONLY)

Status: **NOT OPEN FOR LIVE RIDERS**. This document prepares a Miami-Dade/Broward recruitment cohort while PR #10 remains draft, unmerged and not deployed. Do not distribute live QR tokens or pay driver rewards based on scans or clicks.

## Purpose and scope

Measure whether a free, passenger-facing local discovery guide is understandable, useful, and voluntarily used in active rideshare trips. This is a **field usability and placement test**, not proof of customer purchases, merchant leads, commissions or driver reward eligibility.

- Proposed cohort: 5 drivers, aiming for 3 Miami-Dade and 2 Broward, with a reserve list of 2.
- Proposed duration: 7 days after technical sign-off. No recruitment or spending is authorized by this document.
- Proposed budget (for approval): $50 per participating driver for completed research tasks, up to $250, plus estimated $50 for removable display materials; cap $300 before travel, tax or incidental costs. Payments are for documented participation and feedback, **not per scan, referral or ride**; no promise of future earnings.
- Onboarding eligibility: currently active drivers who voluntarily participate, regularly serve the two pilot counties, have the right to install a removable display, can demonstrate lawful safe placement and agree to a one-week research protocol.
- No driver accounts/vehicle identification supplied here; no recruiting contact list or promises are created.
- If riders cannot access a safely hosted isolated pilot, use **parked-vehicle and volunteer-device simulation only**, not customer trips.

## Gates before any passenger-facing placement

1. PR #10 app Vitest, lint, typecheck, dependency-security review and Next build all pass; review and remediate high/critical dependencies or document assessed exceptions.
2. Full historic migration chain replayed on a disposable Supabase-compatible environment. The passing minimal Postgres fixture alone is not sufficient.
3. Independent QA infrastructure isolated from production, verified local or protected preview. No QA-specific schema to the main Rider Local Guide Supabase project `rodtivwdexjxkdgjgpbl`.
4. HTTP tests: signed 15-minute HttpOnly proof; issuance, reassign, revoke, expiry, missing/forged token, unknown listing, duplicate click, unverified legacy `driver` query, real REST persisted QA-only event. Confirm real test data and zero monetization/payments.
5. QR scan works on both iOS and Android over a real HTTPS URL; no broken redirect, blank page, inaccessible call-to-action or exposed raw token in analytics logs.
6. Display approval: each driver confirms compatibility with their platform rules, vehicle lease/owner requirements, airport restrictions and local safety regulations. Non-branded removable, passenger-facing, no windshield obstruction or flashing displays. Remove at the first objection, rider discomfort or compliance concern.
7. Driver consent and privacy notice approved; no passenger names, GPS trails, trip records, cameras or passenger-level profiling. No pressure to scan or buy. Don't use Uber/Lyft marks or suggest endorsement.
8. Separate written approval to recruit publicly, commit compensation, create external pilot access, issue physical QR codes and start field distribution. Draft PR alone does not authorize these actions.

## Research protocol

**Preflight:** screen five drivers; collect preferred pilot county, approximate daily ride count band (self-report only), availability, smartphone/QR functionality and safe placement photo **without passenger, plates, VIN, PII, GPS or trip data**. Obtain contact details only with consent and store in a restricted roster, outside Git.

**Onboarding (20 minutes, parked):** explain free browsing and non-endorsement; show removable display and QR destination; test a single approved pilot token. Record only driver pseudonymous ID, placement ID and approved assignment; never share raw tokens on public pages.

**Field observation (7 days, only after gates):** driver shows one voluntary passenger-facing display without pitching or requesting scans. Passenger may ignore it. No data collection from individual riders. Pause if the display causes distraction, a complaint or platform questions.

**Daily self-report (2 minutes):** display remained secure? approximate passenger questions or comments (no quotes with identifying details)? navigation issues? any compliance concerns? do not ask drivers to record individual rides.

**End-of-week exit (10 minutes):** usefulness, clarity, trust, QR visibility, passenger questions, whether the driver would keep it, and improvements. A participant can stop or remove the display at any time. Compensation terms should cover withdrawal fairly and be approved before outreach.

## Reporting: falsifiable pilot metrics

- Active approved placements vs enrolled drivers.
- Observed raw scans and deduplicated scans by placement/day, explicitly **not** unique passengers.
- Verified server-side business action clicks; display total plus clicks by catalog listing. An outbound redirect is **not** proof of merchant arrival or a commercial lead.
- Assignment integrity: no events credited to ended/revoked placement; no legacy browser driver query gains verified attribution.
- Driver adherence, safety/compliance incidents, usability feedback and reported passenger questions.
- Proposed progression signals (not final commercial proof): at least 4/5 drivers complete protocol; no safety/security incidents; at least 3/5 report passengers understood the free directory; investigate any repeated errors before expansion. No rewards based on any raw count.

## Pilot status ledger

| Stage | Condition |
| --- | --- |
| Recruitment copy | Draft; approval required |
| Screening form & consent | Draft; approval required |
| App tests/build | Blocking per Dec 18 Mac test log |
| Historic migrations | Not verified |
| Isolated hosted or controlled HTTPS QR path | Not verified |
| Safe physical placement/partner terms | Not verified |
| Driver outreach | NOT STARTED |
| Compensation | NOT AUTHORIZED |
| Live QR distribution | NOT AUTHORIZED |

## Recruitment text — for approval

**Pilot opportunity: South Florida rideshare drivers**

We're inviting a small group of rideshare drivers serving Miami-Dade and Broward to test **Rider Local Guide**, a free mobile guide to local businesses and places for passengers. The study uses an optional, removable passenger-facing QR display and a short feedback process. There is no app download required for passengers, no sales requirement and no promise of referral income.

We propose a seven-day research pilot with onboarding and brief feedback check-ins. A fixed participation stipend is being planned and will be confirmed in writing before anyone enrolls. Drivers must confirm safe, permitted vehicle placement and may stop participating at any time.

If interested, reply with your county, whether you currently drive passengers, and the best way to contact you. Please do not send driver's license numbers, VINs, passenger records or private trip details.

**Rider Local Guide is an independent pilot and is not affiliated with or endorsed by Uber or Lyft.**

## Short consent outline — legal review before use

Participation is voluntary. Display can be removed immediately. The driver is responsible for checking applicable platform/vehicle/airport rules; organizer verifies display positioning. No passenger solicitation or passenger data collection. Limited aggregate QR and outbound-action counts may be processed for usability analysis using anonymous QA IDs. Authorized personnel alone access the roster and audit data. Consent covers study period only; explain retention, withdrawal, payment mechanics and contact information before collecting personal information. Do not represent this outline as final counsel-approved contract.
