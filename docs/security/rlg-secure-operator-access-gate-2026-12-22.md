# Rider Local Guide — Secure Operator Access Gate

**Status:** Design and isolated SQL probe, pending Mac acceptance. **Production:** NO-GO.

## What is verified before this iteration

At `efd329a` the owner independently verified 120/120 unit tests, full TypeScript/Next.js build and the disposable business intake → duplicate/quota → audited review/rejection → verified publication → QR event journey. The review actor was still the shared `RLG_INTERNAL_USERNAME` label under Basic authentication. That is NOT a real individual account or role-based authorization.

## Identity and authorization target

1. Each operator must sign in using a managed identity provider with a verified session and strong multifactor authentication. Prefer Supabase Auth with server-side `getUser` or verified claims and fresh authorization, not unverified browser-provided role headers. Do not trust user-editable `user_metadata`.
2. Maintain separate, stable actor IDs. `pilot_auditor` may read minimal applicant queue fields, `pilot_reviewer` may record a reasoned review/rejection, and `pilot_approver` may independently authorize publication evidence. Access is deny-by-default. A reviewer must never approve their own submission; high-impact decisions require different reviewer/approver identities.
3. Use a server-owned authorization mapping, preferably an access-controlled membership table with revocation-aware rechecks on every write. Do not assign privilege from a caller-supplied email, username, arbitrary JWT metadata or `X-Role` header. Enforce permissions in both the API and database.
4. Record `actor_id`, verified identity provider subject, request ID, timestamp, decision type, linked application, reason, and evidence. Store audit events atomically with the changed application. Audit must be append-only and readable only by authorized personnel.
5. Do not pass a `service_role` key into a browser, or keep it in browser-accessible framework props. Replace shared Basic auth before real applications; require HTTPS, secure cookies, CSRF protection, session expiration, reauthentication for sensitive actions, and action-rate limits.

## Isolated least-privilege proof in this draft

The disposable local fixture now provisions `rlg_qa_auditor` as a PostgreSQL NOLOGIN, NOBYPASSRLS role. Only the exact queue metadata columns are granted SELECT; its RLS policy permits reading those metadata rows. It cannot select private owner/contact fields, issue INSERT/UPDATE/DELETE to intake, or read the reviewer audit table. The local E2E runner uses `SET ROLE` and checks SQL privilege functions plus actual negative SELECT/UPDATE attempts. This role is a test artifact, not a Supabase hosted role migration.

The existing local QA review API remains a **shared Basic-auth test action** using server-only `service_role`. It is NOT proof of per-person identity or sufficient least-privilege approval authority. The read-only operations page continues to use service-role on the server, so replacing that data path remains part of the release gate.

## Required acceptance and independent security work

- Run the isolated SQL auditor probes and existing end-to-end application/QR journey with temporary local containers.
- Independently inspect `pg_roles`, `information_schema.role_table_grants`, `pg_policies`, `has_column_privilege`, default privileges, functions/SECURITY DEFINER grants, and views in a **separate isolated full-schema database**.
- Repair overbroad `anon` and `authenticated` privileges, previously found in local Supabase. Do not apply speculative blanket grant changes to hosted production.
- Reconstruct historical migrations into a clean isolated Supabase database and validate permission assertions for every exposed table and RPC.
- Connect a real operator identity provider and test independent reviewer/approver roles, revoked sessions, unauthorized access, CSRF rejection, audit attribution, and absence of PII in unauthorized reports.

This milestone accepts only the **auditor SQL privilege boundary** when the owner's Mac E2E passes. It does not approve real merchant handling or production QR placement. PR #11 remains draft and unmerged.

## Owner Mac acceptance at cfd053a — local auditor permission boundary PASSED

On December 22, the owner ran `npm run build` at `cfd053a`: **122/122 tests passed across 30 files**, zero lint errors and two previously known `<img>` optimization warnings. TypeScript and Next.js compilation passed, including all internal operator routes.

The owner also completed `bash tests/http/run-local-postgrest-e2e.sh` successfully with disposable PostgreSQL 17, PostgREST and Next.js. Real SQL privilege checks under `SET ROLE rlg_qa_auditor` passed: permitted queue metadata SELECT, denied applicant owner/email/phone SELECT, denied intake UPDATE, denied reviewer audit SELECT. The existing synthetic intake deduplication and contact quota, private review/rejection with independent audit, publication gate, signed QR attribution, stale proof rejection and placement revocation all passed. Docker resources and temporary processes were removed.

**Accepted milestone:** local least-privilege auditor role SQL boundary.

**Still NO-GO for actual merchant applications:** the shared Basic-auth actor has not been replaced by independently verified human identities; the server review API still uses its server-only service_role in disposable QA; full historical migration replay and hosted RLS/grants/SSO remain unverified. No production authorization, merge, deployment, payouts or QR distribution is implied.

The next implementation task is an identity-aware role authorization gate with a verified session and non-user-editable membership mapping. It must be tested first in a separate, disposable environment, not connected to hosted production.
