# Rider Local Guide — disposable local PostgreSQL + PostgREST + Next.js integration

**Status:** Authored on draft PR #10; execution on the user's Colima Mac is pending. No cloud project or remote service is created.

## What this covers

`tests/http/run-local-postgrest-e2e.sh` provisions PostgreSQL 17 in a temporary Docker container, applies the minimal base fixture and the two QR placement migrations in order, inserts **synthetic** active drivers and a synthetic approved business row, and runs PostgREST v12.2.12 with an ephemeral locally signed service-role JWT. Only its API port is published, on `127.0.0.1`. Next.js runs on a separate ephemeral loopback port with a narrowly restricted local-test adapter. The script removes the Docker network, containers, temporary output and Next process on exit.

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

Requires Colima/Docker to be running. May pull the public pinned `postgres:17` and `postgrest/postgrest:v12.2.12` images, which could require internet and time. **No actual successful run is claimed yet.** If it fails, preserve the full nonsecret log output; script must still remove its local containers.

## Scope limitation / next release gates

The base fixture is deliberately minimal. The *entire historical Rider Local Guide migration chain* remains unverified, and this disposable PostgREST simulates, but does **not** fully reproduce, Supabase Auth, hosted network controls, preview SSO, production credentials or client session behavior. The operator interface's Basic authentication is not covered by the positive-path script, which invokes its underlying QA RPC directly. No browser-phone HTTPS QR scan or real driver placement has been tested.

Keep PR #10 **DRAFT / NO-GO**, no hosted Supabase project, no Vercel environment changes, no merge/deploy, no payouts and no driver QR distribution without separate approval.
