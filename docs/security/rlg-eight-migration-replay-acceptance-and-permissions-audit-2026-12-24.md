# Rider Local Guide — Eight historical migrations accepted; read-only security audit pending

**Date:** December 24, 2026. **Release:** NO-GO. **Scope:** isolated local-only Supabase database.

## Owner-verified acceptance

The owner tested the isolated project `rlg-history-replay-dec24` on local Supabase CLI 2.122.0, with effective published port `127.0.0.1:55432->5432/tcp` on the `rlg-history-loopback` Docker network. Other local instances `rlg-pr10-isolated-qa-20261219` and `auth-stack` stayed running.

The owner confirmed that `public.rlg_businesses` did not exist before replay. A strict eight-foundation-table preflight passed, and the three actual managed roles (`anon`, `authenticated`, `service_role`) existed.

The historical baseline diagnostic extracted **8 tables, 16 constraints and 29 indexes** from `supabase/schema-snapshots/20260819145556_remote_schema.sql` WITHOUT carrying historical overbroad grants. Applied this restricted structural baseline, then all eight versioned migration files in chronological order with `ON_ERROR_STOP=1` using `docker exec -i` and stdin. **8/8 migrations PASS**. No migrated data or live hosted connection was used. This proves syntax and historical dependency compatibility *in that isolated Supabase database*, **not** production readiness, data integrity with preexisting rows, or application security.

## Read-only effective-permissions inventory

`tests/db/rlg-effective-permissions-readonly.sql` inventories the ACTUAL post-replay state:
- RLS enabled and forced settings for all public tables and views, and effective SELECT/INSERT/UPDATE/DELETE grants for `anon` and `authenticated`;
- effective SELECT rights for contact/financial columns;
- all public RLS policies;
- all public functions, SECURITY DEFINER status, and effective EXECUTE permissions (including PUBLIC grants through `aclexplode`);
- default privileges for public and global namespaces;
- managed role LOGIN/BYPASSRLS properties.

It uses a `BEGIN READ ONLY` transaction and finishes with `ROLLBACK`. The results are **evidence**, not a security approval. A positive table-level grant may be further constrained by RLS, but permissions must be tested using a realistic non-privileged identity and actual row fixtures before concluding protected data are inaccessible. `service_role` bypasses RLS and must remain server-only.

## Owner Mac read-only audit

Run only after checking that the correct isolated database is still bound to localhost and does not contain customer data:

```bash
cd ~/rlg-pr10-local-qa
git fetch origin fix/rlg-approved-evidence-gate-dec20
git switch --detach FETCH_HEAD

DB=supabase_db_rlg-history-replay-dec24
docker port "$DB" 5432/tcp
docker exec "$DB" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres -Atqc \
 "select to_regclass('public.rlg_merchant_accounts') is not null"

docker exec -i "$DB" \
  psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  < tests/db/rlg-effective-permissions-readonly.sql
```

Require `127.0.0.1:55432` and `t` for the foundational monetization table. **Stop if these don't match.** Report RLS-disabled public tables, effective sensitive column grants, PUBLIC/anon/authenticated RPC execute, and definer routines. Do not copy production secrets or run SQL against cloud `rodtivwdexjxkdgjgpbl`.

## Unclosed gates

1. Review final SQL grants, RLS, policies and public callable RPCs, then execute negative authorization tests as `anon`/`authenticated` in disposable local data.
2. Verify real Supabase Auth user sessions, reviewer/approver membership split and actual hosted-preview isolation in a separate authorized test.
3. Reconcile historical schema snapshot provenance and produce a reviewed, hardened initial migration through current Supabase CLI; current structural baseline is a diagnostic derivative only.
4. Independent security release approval, supply-chain audit, real driver QR field test and merchant publication consent.

**PR #11 remains draft, unmerged; production is unchanged and pilot, payment, commission, and driver reward activation remain NO-GO.**
