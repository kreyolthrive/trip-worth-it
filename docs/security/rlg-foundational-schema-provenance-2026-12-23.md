# Rider Local Guide — Missing foundation migration: provenance and security finding

**Evidence date:** December 23, 2026. **Status:** confirmed historical dependency, not remediated. **Release:** NO-GO.

## First independent replay result

Owner Mac at `bd98231` ran `bash -n tests/db/run-historical-migration-replay.sh` successfully. The clean, disposable PostgreSQL 17 replay stopped on the first of eight migration files:

```
supabase/migrations/20260820180222_rlg_monetization_foundation.sql
ERROR: relation "public.rlg_businesses" does not exist
```

Disposable Docker database and network were removed. The owner's `npm run build` succeeded independently with **139/139 tests across 35 files**, zero lint errors (two existing image warnings), TypeScript and Next.js pass, 18 static pages.

## Original object recovered in repository

The GitHub repository contains an earlier snapshot:

`supabase/schema-snapshots/20260819145556_remote_schema.sql`

This snapshot (August 19, 2026) explicitly creates `public.rlg_businesses`, including its `id`, `slug`, `business_name`, `category`, `is_verified`, `is_active`, and other original listing fields. It also creates foundational `public.drivers`, `public.business_intake_leads`, business analytics, and other existing tables. The monetization migration (August 20, 2026) references `public.rlg_businesses(id)` with an FK in `rlg_merchant_accounts`, confirming that its author expected the earlier remote schema to exist.

**Finding:** The current versioned `supabase/migrations` sequence is not self-contained from a blank database. At least one earlier schema baseline exists only as a saved remote schema snapshot rather than an independently proven initial migration.

## Important security blocker in the snapshot

The August 19 snapshot also contains:
- `GRANT ALL ON TABLE "public"."rlg_businesses" TO "anon"` and `authenticated`;
- `GRANT ALL` on sensitive `business_intake_leads`, `drivers` and related tables to `anon` and `authenticated`;
- broad `ALTER DEFAULT PRIVILEGES` grants on public tables, sequences and functions;
- RLS enabled for several tables, but no demonstrated row policies or independent privilege proof in this snapshot.

Even if enabled RLS denies row access in a given context, broad table/function/default grants are not an acceptable new pilot baseline. **Do not run this raw snapshot as a production migration, and do not blindly strip grants without understanding historical object ownership and application requirements.**

## Next safe acceptance path

1. Recover the snapshot's exact provenance from repository history and compare it to the early live schema expected by the migration chain. Do not claim the snapshot is a complete authoritative schema until this is independently established.
2. Use a separate **disposable isolated Supabase full-stack database** for a baseline + eight-migration replay; Supabase-managed roles, schemas, extensions and object owners make plain PostgreSQL insufficient for proving complete compatibility.
3. Derive a new, reviewed *security-hardened* baseline from documented DDL, removing overbroad grants and defining explicit RLS policies and role privileges; any real migration filename must be generated using the current Supabase CLI, not manually guessed.
4. Verify baseline privileges before proceeding: anonymous/authenticated cannot read application contact data, edit merchant approvals, access review audit or invoke administrative RPCs. Verify role/default/function/view permissions explicitly.
5. Independently inspect all eight subsequent migrations for expected baseline columns, FK requirements, grants, SECURITY DEFINER functions, view security, and destructive operations, then replay with `ON_ERROR_STOP=1` in chronological order.
6. Require separate reviewer and approver role controls and real provider-issued Auth sessions before any live business onboarding.

**Current position:** the missing `rlg_businesses` migration has been traced to the August 19 schema snapshot, but no recovered and security-approved baseline has yet been replayed. The initial migration failure remains a true NO-GO until this evidence is closed.

No hosted SQL was executed; PR #11 remains draft. No paid services, real QR deployments, payouts or merchant billing.
