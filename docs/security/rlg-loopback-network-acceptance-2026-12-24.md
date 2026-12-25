# Rider Local Guide — Localhost bind accepted; historical SQL replay next

**December 24, 2026. Draft-only. Release NO-GO.**

Owner Mac created dedicated Docker bridge network `rlg-history-loopback` with option `com.docker.network.bridge.host_binding_ipv4=127.0.0.1`. The disposable Supabase CLI 2.122.0 project `rlg-history-replay-dec24` was restarted on that network using `--network-id rlg-history-loopback` and database-only excludes. The actual `docker ps` mapping showed `127.0.0.1:55432->5432/tcp`, with the original `rlg-pr10-isolated-qa-20261219` on 127.0.0.1:55422 and `auth-stack` on 127.0.0.1:54321/54322/54324 still running.

`docker inspect .HostConfig.PortBindings` returned `{"5432/tcp":[{"HostIp":"","HostPort":"55432"}]}`. Empty HostIp signifies an unspecified per-binding IP; the dedicated bridge's host_binding_ipv4 default explains the observed 127.0.0.1 binding. Do **not** treat the empty HostIp field alone as a demonstrated security boundary; the effective `docker ps` mapping is the accepted evidence. Supabase CLI continues to print a generic warning about 0.0.0.0, which does not override the actual observed mapping.

**Accepted gate:** genuine Supabase-managed roles exist; isolated database port publishes to localhost; adjacent local projects preserved. **Not yet verified:** any of eight historical migrations in this database, RLS/privilege safety, actual Auth provider, hosted project.

## Strict preflight before any SQL

1. From the repository checkout, verify `docker ps` contains `supabase_db_rlg-history-replay-dec24` with the exact `127.0.0.1:55432->5432/tcp` mapping. Verify the actual network and that the other local QA containers are unchanged.
2. Check `current_database() = 'postgres'`, the three managed roles and `to_regclass('public.rlg_businesses') IS NULL`. If the table already exists, **stop** and investigate; the local Supabase CLI restored its database volume from backup, so a clean empty project schema must not be assumed.
3. Generate the restricted structure-only diagnostic SQL with `node tests/db/extract-structural-baseline.mjs <new-temp-file>`; it must not import the old broad GRANT ALL/default-privilege DDL.
4. Use `docker exec -i supabase_db_rlg-history-replay-dec24 psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres` and stdin redirection to apply the structural baseline and **then** each eight migrations sequentially in filename order. Fail at the first missing dependency; do not patch by granting broad permissions or adding unreviewed placeholder tables.
5. After replay (even if complete), separately audit effective grants, RLS policies, SECURITY DEFINER functions and role boundaries. A syntactic pass does not authorize release, merchant billing, driver rewards, customer onboarding or production.
6. Do not run `supabase db push`, `supabase db reset`, or `supabase link`. Stop only the dedicated project when finished with `supabase stop --project-id rlg-history-replay-dec24`.

The published hosted Supabase URL from the owner is not needed for this isolated verification; no hosted SQL or production changes authorized.
