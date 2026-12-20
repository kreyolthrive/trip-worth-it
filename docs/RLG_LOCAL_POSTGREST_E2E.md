# Rider Local Guide — disposable local PostgreSQL + PostgREST + Next.js integration

**Status:** Authored on draft PR #10; execution on the user's Colima Mac is pending. No cloud project or remote service is created.

## What this covers

`tests/http/run-local-postgrest-e2e.sh` provisions PostgreSQL 17 in a temporary Docker container, applies the minimal base fixture and the two QR placement migrations in order, inserts **synthetic** active drivers and a synthetic approved business row, and runs PostgREST v16.5 with an ephemeral locally signed service-role JWT. Only its API port is published, on `127.0.0.1`. Next.js runs on a separate ephemeral loopback port with a narrowly restricted local-test adapter. The script removes the Docker network, containers, temporary output and Next process on exit.

`tests/http/rlg-local-postgrest-journey.mjs` then exercises actual HTTP endpoints:

- No-token PostgREST placement-table read denied for anonymous caller.
- Invalid QR / unknown business rejected.
- QA placement issued by authorized PostgREST RPC using an opaque token hash.
- Real `/p/[token]` redirects to `/miami`, sets a secure signed HttpOnly cookie, and writes a QA raw scan.
- Duplicate scan in five-minute bucket results in one authoritative scan row.
- Legacy `driver` / arbitrary `url` query without signed proof does not generate an authoritative event or redirect to the forged destination.
- Cookie-bound `/go/[businessSlug]` redirects and writes exactly one QA click, even after repeated requests.
- Reassigning the placement invalidates the old cookie's authority while allowing a current driver to scan and click.
- Revoking the placement prevents new scans/click attribution while preserving the four prior QA events.

All tokens are ephemeral, unsigned personal data is absent, and no payments/driver payouts are invoked. A scan, redirect or click is **not a qualified customer or financial event**.

## How to run on the dedicated Mac QA worktree

```bash
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
npm ci
npm run build
bash tests/http/run-local-postgrest-e2e.sh
echo "Positive HTTP exit: $?"
docker ps -a --filter "name=rlg-e2e-"
```

Requires Colima/Docker to be running. May pull the public pinned `postgres:17` and `public.ecr.aws/supabase/postgrest:v16.5` images, which could require internet and time. **No actual successful run is claimed yet.** If it fails, preserve the full nonsecret log output; script must still remove its local containers.

## Scope limitation / next release gates

The base fixture is deliberately minimal. The *entire historical Rider Local Guide migration chain* remains unverified, and this disposable PostgREST simulates, but does **not** fully reproduce, Supabase Auth, hosted network controls, preview SSO, production credentials or client session behavior. The operator interface's Basic authentication is not covered by the positive-path script, which invokes its underlying QA RPC directly. No browser-phone HTTPS QR scan or real driver placement has been tested.

Keep PR #10 **DRAFT / NO-GO**, no hosted Supabase project, no Vercel environment changes, no merge/deploy, no payouts and no driver QR distribution without separate approval.


## December 19 — PostgREST startup failure in initial Mac run

User launched Colima successfully, and Docker Engine 29.2.1 responded using the local Colima Unix socket. The first positive HTTP QA attempt on commit `a7bc25e` replayed the minimal fixture and both QR migrations successfully, but PostgREST did not become healthy; script reported `[E2E] PostgREST startup failed`, with `docker logs` unable to find the already auto-removed container. Exit code **1**. The disposable network and containers were cleaned up, and `docker ps -a --filter name=rlg-e2e-` was empty. No QR scan or authenticated REST assertions ran.

Follow-up commit `464f8f5` changes this *test-only* PostgREST image to `public.ecr.aws/supabase/postgrest:v16.5`, a version already shown running in a **separate existing local stack** on the user's Mac. It removes the `--rm` option from the disposable PostgREST container to preserve exit details until the cleanup trap and prints inspect state/exit/error plus a bounded tail of startup logs on failure. It **does not** use or alter the existing `supabase_rest_auth-stack` container or existing local Supabase databases. This is a diagnostic and compatibility adjustment, **not yet verified by a rerun**.

If PostgREST still fails, capture the full `[E2E]` failure and bounded diagnostics rather than repeatedly changing dependencies or wiping Colima. All application and database results before PostgREST startup remain separate acceptance evidence. Full historical migration replay and hosted HTTPS testing remain pending.


## December 19 — PostgREST reached; initial RPC failure traced to fixture loading

User ran the positive-path harness at `557b607` in the dedicated local QA worktree. Both migrations succeeded. PostgREST and Next.js each responded on loopback; the real HTTP script passed anonymous placement-table access denial, invalid QR 404, and unknown business 404. The first `rlg_admin_qa_placement` issue RPC returned HTTP 400 with PostgreSQL `Driver not active`, so **no positive QR issuance/scan/click was verified**. Runner exit code was **1**, and `docker ps -a --filter name=rlg-e2e-` confirmed disposable container cleanup.

Diagnosis from inspecting the test harness: the synthetic QA driver/listing SQL was supplied to `docker exec` via a heredoc **without `-i`**, so Docker did not attach standard input and silently skipped the fixture rows; the existing script redirected psql output and did not assert row counts. This is a test-runner fixture-loading defect, **not evidence of an actual driver being suspended or the application incorrectly rejecting one**.

Patch `aebfe66`: use `docker exec -i` for SQL fixture insertion, and assert that two synthetic drivers are active and one synthetic business listing exists before launching PostgREST. Fails closed with fixture details if absent. This is not yet verified by a new Mac execution.

Next run from the QA worktree:

```bash
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash tests/http/run-local-postgrest-e2e.sh
echo "Positive HTTP exit: $?"
docker ps -a --filter "name=rlg-e2e-"
```

No rebuild is necessary from this **shell-only** runner change when the earlier Next.js build exists and matches the application source. Full historical migration replay and hosted HTTPS remain separate acceptance gates.


## December 19 — valid QR succeeds but scan event persistence fails (Mac run)

At PR SHA `41fbf68`, user ran the disposable positive integration harness. PostgreSQL/QA fixtures/two migrations, PostgREST and Next.js all started; anonymous REST placement read denied; invalid QR/unknown listing returned 404; **authorized QA placement issuance RPC passed**, valid QR scan returned **303** and minted secure HttpOnly signed 15-minute cookie; repeat scan also returned 303. However, the first persisted QA scan count assertion failed (**expected 1, observed 0**) and Next logged `[rlg:placement] scan telemetry was not persisted` twice. The HTTP runner returned **exit 1** and removed all disposable containers/networks.

**Interpretation:** A successful 303/secure cookie is *not* proof of stored scan attribution. The failure occurs at the QR server's PostgREST POST to `rlg_placement_events`, rather than placement lookup, authorization, or issuance. The exact REST/SQL error was not exposed by the original generic logger; it is **not yet proved** whether this is a PostgREST request, database trigger, role/privilege or conflict-header issue.

QA diagnostic patches:
- `0e84ec4`: in *explicit loopback-only QA mode* log bounded, sanitized PostgREST error status/code/message when writing an event fails; existing hosted errors remain generic.
- `a98414a`: label expected scan/click count assertions so a retry identifies precisely which persisted record type is absent; remove a now-unused test import.

A rebuild is **required** to incorporate the server-side logger. From the dedicated clean QA worktree:

```bash
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
npm run build
bash tests/http/run-local-postgrest-e2e.sh
echo "Positive HTTP exit: $?"
docker ps -a --filter "name=rlg-e2e-"
```

If it fails again, collect the `[rlg:placement:local-qa] event POST rejected` status/code/message and the labeled `[QA HTTP] FAIL` without exposing any JWT, raw QR token or private database URL. No hosted database, preview SSO, production or financial action was changed. Full historical replay, client HTTPS and real-passenger validation remain NO-GO.


## December 19 — 404 on QR entry after successful issuance (latest Mac evidence)

At commit `a4a34f4`, the dedicated Mac QA runner again replayed both placement migrations and loaded two synthetic active drivers plus one active test listing. PostgREST and Next.js started, denied anonymous placement reads, and rejected invalid token/unknown business. The QA issuance RPC **passed**, but the immediately following real QR scan returned **404 rather than 303**. Runner exit was **1**; disposable resources were removed. This run never reached the scan-event POST diagnostic, so the earlier missing scan persistence issue is **still open**. No claim of successful positive path.

Added targeted QA-only diagnostic/replay checks:
- `0317b53`: local-loopback-only placement resolver logs a short reason for invalid token, absent active placement, missing/multiple active assignment, failed assignment timing, inactive driver or PostgREST read non-2xx. No token, hash, row identifiers, JWT, or key logged.
- `8a4a8e2`: after QA issuance RPC, the driver script independently queries placement, assignment and active driver via PostgREST and asserts the expected active QA data before calling `/p/[token]`. Errors are identified at the REST layer.
- `3464df3`: the QR route records only a bounded sanitized exception reason in explicit local loopback QA; hosted behavior still returns generic 404.

These changes require a Next.js rebuild before rerunning. In `~/rlg-pr10-local-qa`:

```bash
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
npm run build
bash tests/http/run-local-postgrest-e2e.sh
echo "Positive HTTP exit: $?"
docker ps -a --filter "name=rlg-e2e-"
```

Inspect only the `[QA HTTP]` and `[rlg:placement:local-qa]` messages; these distinguish REST issuance visibility, invalid token or assignment timing, server configuration, and event-write rejection. No production, hosted Supabase, Vercel or existing Mac Supabase stack is touched. Keep PR #10 DRAFT/NO-GO until valid scan AND authoritative persisted QA scan/click, reassignment and revocation all pass.


## December 19 — confirmed SQLSTATE 42501 on scan insert, local fixture privilege fix

User Mac at `6284cc8` completed 77/77 tests, Next.js build, disposable fixture and both QR migrations. PostgREST issued the QA placement successfully and independently read its placement, assignment and driver; live `/p/[token]` returned HTTP 303 with a signed HttpOnly Secure 15-minute cookie; repeated scan also returned 303. Both scan event POST attempts failed with PostgREST HTTP 403, SQLSTATE **42501**, message **`permission denied for table drivers`**. Database event count remained **0** instead of expected 1; runner exited **1** and cleaned all `rlg-e2e-` containers.

Root cause from inspected code: the newer `rlg_guard_placement_event_authority()` trigger verifies the active driver with `SELECT ... FROM public.drivers ... FOR SHARE` in the security-invoker trigger context. PostgreSQL requires **UPDATE privilege** to acquire that row lock. The **minimal disposable fixture** granted `service_role` only SELECT on `drivers`, which allowed the REST driver lookup but not the event trigger's locking read. This does not prove hosted database privileges are correct.

Patch `51ee5ba` changes only `tests/db/rlg-pr10-local-fixture.sql` to grant `service_role` SELECT and UPDATE on synthetic `drivers`. It does **not** grant privileges to `anon` or `authenticated`, touch hosted schema or alter QR logic. Patch `5351c90` asserts in the disposable PG database that `service_role` has SELECT+UPDATE and that anonymous/authenticated roles lack UPDATE before starting PostgREST.

**Patch not yet executed on user Mac.** Since only SQL fixture and shell preflight changed, the existing Next build can be reused. In `~/rlg-pr10-local-qa`:

```bash
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
bash tests/http/run-local-postgrest-e2e.sh
echo "Positive HTTP exit: $?"
docker ps -a --filter "name=rlg-e2e-"
```

Required new evidence: persisted QA raw scan with deduplication, then signed business click, rebinding after reassignment and revocation with zero extra credit. If a new SQL privilege error occurs, do not expand grants indiscriminately; inspect trigger ownership and least privilege in this disposable fixture. Do not declare full Supabase historical migration replay, hosted RLS/Auth, HTTPS/mobile or any live pilot passed.


## December 19 — active QR assignment REST lookup returned zero despite issued row

Mac test at `925e7c9` successfully replayed the minimal fixture and both QR migrations, verified the two synthetic drivers and service-role locking privilege, started PostgREST and Next.js, denied anonymous REST placement reads, rejected invalid token and unknown business, issued the QA placement and independently read its placement, assignment and driver via REST. However, `/p/[token]` returned HTTP **404**; local-only logs read `expected one active assignment, got 0`, and the end-to-end test exited **1**. The scan insert was not reached in this run. Cleanup succeeded.

The QR resolver issued a PostgREST assignment query combining `status=eq.active`, `valid_from=lte.<URL-encoded timestamp>`, and `or=(valid_until.is.null,valid_until.gt.<URL-encoded timestamp>)`. Since the separate HTTP test had just independently retrieved the active assignment, the discrepancy is in **the filtered REST lookup**, rather than proof that no approved assignment exists. The exact predicate component was not individually isolated.

Patch `a5e0a87` removes timestamp filters from the REST request, **retaining placement ID and active-status filters** plus `limit=2`. The existing server-side `isPlacementUsable()` still rejects any assignment whose `valid_from` is later than now or whose `valid_until` is at/before now. The existing database unique index enforces at most one currently active assignment per placement. The server fails closed for missing/multiple, inactive, revoked, expired or future assignments. This change reduces PostgREST filtering differences while preserving assignment time validation; this diagnosis is plausible but **not yet verified by a new run**.

The prior scan-event SQLSTATE `42501` was addressed separately by a disposable fixture grant and preflight; a full positive scan/click and revocation run must still pass before acceptance. Rebuild required because `lib/rlgPlacementServer.ts` changed.

```bash
cd ~/rlg-pr10-local-qa
git status --short
git fetch origin feat/rlg-qr-journey-continuation-20261215
git switch --detach FETCH_HEAD
npm run build
bash tests/http/run-local-postgrest-e2e.sh
echo "Positive HTTP exit: $?"
docker ps -a --filter "name=rlg-e2e-"
```

Only local QA branch source changed; no hosted database or production access was performed. PR #10 remains draft / NO-GO.


## December 19, 2026 — COMPLETE LOCAL POSITIVE HTTP E2E PASS (user Mac output)

At branch commit `3e58db0d299d19890064f74fbb7a18bddeabf298` the user ran `npm run build` in `~/rlg-pr10-local-qa`, then `bash tests/http/run-local-postgrest-e2e.sh`. Their terminal output recorded:

- `npm run build`: 15/15 Vitest files, **77/77 tests passed**; ESLint **0 errors / 3 warnings**; TypeScript and Next.js 16.5.3 production compilation succeeded; **19/19** static pages generated.
- Disposable PostgreSQL 17 applied **minimal QA base fixture** plus `20261215160000_rlg_vehicle_placement_security.sql` and `20261215171000_rlg_vehicle_placement_admin_qa.sql`. Synthetic 2-driver/1-listing fixtures and local `service_role` row-lock privilege assertions passed.
- Disposable PostgREST and Next.js responded on separate loopback ports.
- Real HTTP script PASS: anonymous placement reads denied; invalid QR and unknown listing rejected; authorized QA issue RPC; issued placement, active assignment and driver independently readable.
- Real HTTP script PASS: valid `/p/[token]` **303**, Secure HttpOnly SameSite=Lax signed 15-minute placement cookie; repeat scan **303**; exactly one persisted raw-scan event per assignment/window.
- Real HTTP script PASS: unverified no-cookie `/go` redirect **307**, forged `driver` and arbitrary `url` parameters did not award placement credit or control redirect; two signed business redirects **307** with **one** persisted deduplicated QA click.
- Real HTTP script PASS: replacement driver invalidated the prior driver's signed cookie, new scan/click correctly attributed to replacement driver, revocation blocked further QR scans and new attribution while preserving **four** earlier QA events (one scan + one click per assignment).
- Runner printed `[QA HTTP] PASS real local Next.js + PostgREST + PostgreSQL integration, QA ONLY` and `[E2E] PASS disposable local positive-path QR integration`.
- **Exit code 0** independently reported. `docker ps -a --filter name=rlg-e2e-` showed **zero** remaining QA containers. No hosted Supabase connection, real riders, payments, payout or production deployment.

**Acceptance decision:** mark the **minimal-fixture disposable local QR HTTP positive-path integration** PASS, replacing all earlier failures as historical debugging notes. This is **NOT** full release approval. Remaining gates: complete historical Supabase migrations replay; actual hosted Supabase RLS/privileges and Auth/operator authentication; HTTPS SSO-protected preview with its own distinct hosted database and real phone scan; CI failure reconciliation; controlled edge cases beyond this harness (e.g., expired signed cookie, tampering); independent security signoff and user-authorized field pilot. PR stays DRAFT / NO-GO, and this PASS does not authorize production changes.
