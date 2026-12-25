# LocalWorth direction — defensible discovery, increment 1

Working application remains Rider Local Guide. LocalWorth and Worth Discovering
are provisional brand concepts; no legal clearance or rename is implied.
This increment targets the user's local checkpoint 079e067, based on 8ddfcba,
not the diverged PR #13 head. Preserve the original work and the existing PRs.
This is an incremental patch for that checkout. Do not merge the parallel survey
from PR #13: the existing local passenger/driver feedback authority and table are
the canonical source for this QA increment.

## Defensibility strategy and sequence

A QR code, a directory, and subscription pricing can be copied. The defensible
asset is the repeatable ability to identify overlooked quality businesses,
secure permission and build trust with local operators, and demonstrate value
from genuinely useful discoveries.

| Priority | Engineering / operational deliverable | Acceptance indicator |
| --- | --- | --- |
| 1 | Trusted evidence and internal impact: QR attribution, feedback, scoped aggregate | Real disposable DB round-trip, cross-run denial/exclusion, denominators, no proof inflation |
| 2 | Local Excellence qualification and versioned decision history (75/100 provisional threshold) | Required identity, independence and applicable licensing gates; evidence and human review, payment cannot influence eligibility |
| 3 | Founder-approved stories, imagery and nomination workflow | Separate ownership/publication/partnership status, permission evidence, correction and revocation workflow |
| 4 | Fair discovery and regional coverage | Relevance, context and exposure rotation; identical organic eligibility/ranking when subscription changes |
| 5 | Merchant growth tools | Own-merchant authorization, meaningful impact reports, useful actionable insights, export and correction rights |
| 6 | Community $0, Growth $49, Growth Pro $99 (unapproved hypotheses) | Independent entitlement and billing records; test provider events, idempotency, cancellation, non-subscriber organic parity; no live payment |
| 7 | Local distribution relationships | Authorized removable QR placements, driver observations, controlled pilot, no financial rewards or assumed acquisitions |
| 8 | Replication by city | Evidence and freshness, quality rubric, local reviewer capacity, verified merchant value, local distribution density |

Measure qualified discovery and outcomes without conflating clicks, self-reported
intent, confirmed visits or purchases. A durable moat is a learning and relationship
loop, not unnecessary exclusivity, selling personal data, or locking in merchants.
Founder stories and assets must be permissioned. Passportable consumer data is not
required. Start with editorial quality and transparent rotation rather than a
claimed complex AI recommendation system.

Next qualification design (not implemented in this increment): independent
identity/ownership, operational status, and applicable license/safety checks;
six evidence-backed score dimensions (25 quality, 20 customer experience,
20 authenticity, 15 independence/local ownership, 10 professionalism,
10 meaningful discovery). Unknown evidence means review required, not zero
or automatic publication. Score is a reviewer decision aid, not public ranking
or automatic approval. Keep score versions, sources and approval audit
independent of subscription and sponsored eligibility.

## Increment 1: internal impact dashboard

* One existing passenger/driver survey source; selected approved-business cards
  link directly to the existing feedback form and the original support-local
  message is preserved. Added the self-reported "learned something new about a
  business I knew" option without reclassifying previous responses.
* `/internal/merchant-impact` is a dynamic internal operator page using the
  existing /internal Basic-auth boundary and the stricter feedback QA guard.
  It reads only the current run's bounded, explicit aggregate projection.
* The read-only security-invoker view unifies **observations** using UNION ALL
  before aggregation (no event/feedback join multiplication). The server role
  reads; anon, authenticated and auditor have no grants. No raw survey answers,
  personal identity, driver IDs or tokens are projected by this view.
* Reports distinguish raw scan events, outbound clicks, guide responses,
  business-specific novelty and stated intent, and driver weekly check-ins.
  All counts are synthetic QA evidence. No distinct-human, qualified-visit,
  actual visit, purchase, revenue or merchant ROI claims. A missing or partial
  snapshot displays unavailable rather than fake zeros.
* The SQL is disposable fixture-only; never apply it to hosted Supabase.
  Replay fresh fixtures rather than treating the revised CHECK as a hosted migration.
  No production code changes, Vercel config edits, new resources or live billing.

## Evidence

Executed using Node 24 in the reconstructed source workspace:
`node --test tests/feedback/run-local-feedback-tests.mjs` (22 pass).
`bash -n tests/http/run-local-postgrest-e2e.sh`,
`node --check tests/http/rlg-local-postgrest-journey.mjs`, and
`git diff --check` passed. Unit reader tests use injected fetch responses;
the Next server-only marker is stubbed only during Node tests.
The reconstructed workspace is not the full repository; Next build and SQL
execution are not claimed. Run from the original local Mac checkout:

    node --test tests/feedback/run-local-feedback-tests.mjs &&
    npm run build &&
    bash tests/http/run-local-postgrest-e2e.sh

New E2E assertions exercise empty and populated authenticated page, anonymous
access denial, actual DB view privileges, synthetic different-run exclusion,
business responses, scan/click reconciliation and summary mutation denial.
A full pass is required before advancing to qualification workflow integration.
Actual merchant login/scope authorization, hosted isolation, real placement
permissions, consent and retention review, release and pilot approval remain open.
