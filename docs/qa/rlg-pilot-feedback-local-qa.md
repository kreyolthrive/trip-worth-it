# Passenger feedback and driver weekly check-in — disposable QA increment

Base: PR #13 `a8a55811e4c363e3482f2644c87bd32313bc83eb`. No live resources changed. This is a patch for an existing checkout, not a hosted deployment.

## Executed evidence

`node --test tests/feedback/run-local-feedback-tests.mjs` (Node 24): 12 passing tests, including request-handler tests using injected mock persistence and assignment resolution. This is not a database, Next.js build, browser, or real driver identity test. The request runner resolves only two local TypeScript imports with Node's registerHooks.

Run from the full checkout: `npm run test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`. Do not provide any hosted credentials while testing this branch. This patch was prepared from exact GitHub source snapshots; a normal clone failed TLS verification and installed Next.js dependencies were unavailable. The official Next.js Route Handlers and Server and Client Components references were consulted as fallback. No TLS checks were disabled.

## Local-only acceptance setup (not executed)

1. Start the repository's established **disposable loopback** PostgREST/placement QA stack and verify its target and credentials; never point at an existing Supabase project. Apply `tests/db/rlg-pilot-feedback-local-qa.sql` ONLY to the validated disposable database, after the existing QA placement and publication schema. This intentionally is not a hosted migration. Confirm PostgREST schema cache exposes the table. Test policy/privilege denials and the insert/immutability triggers before relying on any persistence.
2. Retain the existing preview, loopback adapter and placement QA run/signing configuration. Set `RLG_LOCAL_APP_ORIGIN` to the exact externally visible disposable Next origin (e.g. `http://127.0.0.1:3000`, port 1024–65535, no path or trailing slash). The HTTP runner sets this from its allocated app port. Do not derive the expected origin from client headers or the normalized Next request URL. Set `RLG_FEEDBACK_QA=DISPOSABLE_LOCAL_ONLY` and a separate secret `RLG_FEEDBACK_DRIVER_QA_KEY` (48+ characters; never reuse any DB or placement key). The guard explicitly denies Vercel, hosted databases, missing/mismatched local keys and missing QA run IDs.
3. Use an authorized synthetic placement to test `/p/[token]` -> `/discover` with a secure cookie and voluntary survey. For selected-business feedback, only currently approved businesses are eligible; a selection is still self-report, not proof of a view or visit. The survey does not ask for passenger names, email, ride details or free text.
4. For a synthetic driver, issue a private one-day invitation from the local terminal with `node tests/feedback/issue-driver-qa-invitation.mjs <placement_uuid> <assignment_uuid> <driver_uuid> <campaign_code>`. Use the token privately at `/driver-weekly-feedback`; do not put it in URLs or public QR displays. The token authorizes a QA check-in, not a real driver authenticated account. Backend revalidates the existing placement/assignment and driver at submit time. Week definition: Monday UTC. Reassignment/revocation must be tested in the actual database.
5. Export only authorized QA feedback rows to JSON and run `node tests/feedback/report-qa.mjs <qa-export.json> <qa-run-uuid>` for separate guide, business and driver response counts. Never send QA figures as merchant performance. Each result has an explicit response denominator; responses and stated intent are not customers, clicks or revenue. Driver card observations are subjective, not experimental conversion rates. One response per signed passenger context and selected subject, not per verified human. One driver response per QA run/week.

## Remaining acceptance

No live data, recruitment, merge, deployment, payments or production migration authorized. SQL replay/adversarial grants tests, full build, actual mobile UX, privately authenticated real driver sessions, distributed traffic mitigation, retention/consent policy, and actual merchant reporting permissions remain open. The merchant evaluation survey and downloadable merchant report remain a separate increment. No financial operation is implemented here.
