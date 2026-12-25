-- Minimal disposable PostgreSQL fixture for PR #9/#10 placement migration tests.
-- Not a substitute for replaying the real historical Rider Local Guide migrations.
-- Run ONLY in an isolated throwaway PostgreSQL container.
begin;
do $body$
begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls;end if;
 if not exists(select 1 from pg_roles where rolname='rlg_qa_auditor') then create role rlg_qa_auditor nologin nobypassrls;end if;
end $body$;
grant usage on schema public to service_role;
create table public.drivers (
 id uuid primary key default gen_random_uuid(),
 driver_slug text not null unique,
 city text,
 status text not null default 'active',
 created_at timestamptz not null default now()
);
create table public.rlg_businesses (
 id uuid primary key default gen_random_uuid(),
 slug text not null unique,
 business_name text not null,
 category text not null,
 description text,
 -- Minimal schema parity for the approved-only publication view / recommendation API.
 address text,
 phone text,
 latitude double precision,
 longitude double precision,
 localness_score numeric not null default 0.850,
 quality_score numeric not null default 0.750,
 is_verified boolean not null default false,
 neighborhood text,
 city text default 'Miami',
 state text default 'FL',
 website text,
 image_url text,
 logo_url text,
 rating numeric(3,2),
 price_tier text,
 participation_tier text default 'free',
 is_active boolean not null default true
);
-- Disposable operator memberships: only service_role may query/write these.
-- Role strings are never accepted from the review caller.
create table public.rlg_operator_memberships (
 operator_id uuid primary key,
 role text not null check (role in ('auditor','reviewer','approver')),
 active boolean not null default true,
 updated_at timestamptz not null default now()
);
alter table public.rlg_operator_memberships enable row level security;
revoke all on public.rlg_operator_memberships from public, anon, authenticated, rlg_qa_auditor;
grant select, insert, update (role, active, updated_at) on public.rlg_operator_memberships to service_role;

-- Disposable intake storage mirrors the fields written by /api/business-intake.
-- No hosted migration is implied; applications do not grant publication.
create table public.business_intake_leads (
 id uuid primary key default gen_random_uuid(),
 business_name text not null, owner_name text not null,
 phone text, email text, category text not null,
 business_description text not null, website text,
 address_or_service_area text, offer text, preferred_cta text not null,
 logo_or_image_url text, notes text,
 consent_to_feature boolean not null default false,
 source text not null, reviewed_business_id uuid references public.rlg_businesses(id),
 reviewed_by text, reviewer_id uuid references public.rlg_operator_memberships(operator_id), review_reason text,
 status text not null default 'new'
   check (status in ('new', 'reviewed', 'rejected')),
 created_at timestamptz not null default now()
);
-- Local-only deterministic dedupe. Never put raw applicant contact details
-- in public responses; this key stays inside the restricted database.
create unique index rlg_intake_identity_unique_qa
on public.business_intake_leads (
 lower(btrim(business_name)),
 coalesce(nullif(lower(btrim(email)), ''),
          nullif(regexp_replace(phone, '[^0-9]', '', 'g'), ''))
);

-- Local-only contact submission quota: max 3 *new* businesses per rolling
-- 24h. Serialize requests sharing a contact to close concurrent bypass.
-- This is not a replacement for hosted per-IP / bot abuse protection.
create or replace function public.rlg_local_intake_quota()
returns trigger language plpgsql security invoker
set search_path = public, pg_temp as $quota$
declare
 contact_key text;
 recent_count integer;
begin
 contact_key := coalesce(nullif(lower(btrim(new.email)), ''),
   nullif(regexp_replace(new.phone, '[^0-9]', '', 'g'), ''));
 if contact_key is null then
   raise exception 'Missing contact key' using errcode = '22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(contact_key, 0));
 select count(*) into recent_count
 from public.business_intake_leads b
 where coalesce(nullif(lower(btrim(b.email)), ''),
     nullif(regexp_replace(b.phone, '[^0-9]', '', 'g'), '')) = contact_key
 and b.created_at > now() - interval '24 hours';
 if recent_count >= 3 then
   raise exception 'Local intake quota reached' using errcode = 'P0001';
 end if;
 return new;
end;
$quota$;
revoke all on function public.rlg_local_intake_quota()
 from PUBLIC, anon, authenticated;
grant execute on function public.rlg_local_intake_quota() to service_role;
create trigger rlg_local_intake_quota_guard
before insert on public.business_intake_leads
for each row execute function public.rlg_local_intake_quota();

-- An explicit NOLOGIN, NO BYPASSRLS security probe role. It can read
-- business queue metadata, never private applicant contact fields or
-- reviewer decisions. This role is not provisioned in hosted Supabase.
grant usage on schema public to rlg_qa_auditor;
alter table public.business_intake_leads enable row level security;
grant select (id, business_name, category, status, created_at, reviewed_business_id)
 on public.business_intake_leads to rlg_qa_auditor;
create policy rlg_qa_auditor_read_queue on public.business_intake_leads
 for select to rlg_qa_auditor using (true);
revoke all on public.business_intake_leads from public, anon, authenticated;
grant select, insert on public.business_intake_leads to service_role;
grant update (status, reviewed_business_id, reviewed_by, reviewer_id, review_reason)
 on public.business_intake_leads to service_role;

-- Atomic, append-only QA reviewer decisions. No real operator identity is
-- authenticated here: reviewed_by is a test actor label and not SSO proof.
create table public.rlg_business_intake_review_audit (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null references public.business_intake_leads(id),
 old_status text not null,
 new_status text not null,
 reviewed_business_id uuid references public.rlg_businesses(id),
 reviewed_by text not null,
 reviewer_id uuid not null references public.rlg_operator_memberships(operator_id),
 review_reason text not null,
 created_at timestamptz not null default clock_timestamp()
);
alter table public.rlg_business_intake_review_audit enable row level security;
revoke all on public.rlg_business_intake_review_audit from PUBLIC, anon, authenticated;
grant select, insert on public.rlg_business_intake_review_audit to service_role;

create or replace function public.rlg_audit_business_intake_review()
returns trigger language plpgsql security invoker
set search_path = public, pg_temp as $review$
begin
 if new.status is not distinct from old.status
    and new.reviewed_business_id is not distinct from old.reviewed_business_id then
   return new;
 end if;
 if old.status <> 'new' or new.status not in ('reviewed', 'rejected')
    or length(trim(coalesce(new.reviewed_by, ''))) < 3
    or new.reviewer_id is null
    or not exists (select 1 from public.rlg_operator_memberships m where m.operator_id = new.reviewer_id and m.role = 'reviewer' and m.active)
    or length(trim(coalesce(new.review_reason, ''))) < 8
    or length(new.review_reason) > 500
    or (new.status = 'reviewed' and new.reviewed_business_id is null)
    or (new.status = 'rejected' and new.reviewed_business_id is not null) then
   raise exception 'Invalid QA business review transition';
 end if;
 insert into public.rlg_business_intake_review_audit(
    application_id, old_status, new_status, reviewed_business_id,
    reviewed_by, reviewer_id, review_reason)
 values (new.id, old.status, new.status, new.reviewed_business_id,
    new.reviewed_by, new.reviewer_id, new.review_reason);
 return new;
end;
$review$;
revoke all on function public.rlg_audit_business_intake_review()
 from PUBLIC, anon, authenticated;
grant execute on function public.rlg_audit_business_intake_review() to service_role;
create trigger rlg_business_intake_review_audit_trigger
before update on public.business_intake_leads
for each row execute function public.rlg_audit_business_intake_review();


alter table public.drivers enable row level security;
alter table public.rlg_businesses enable row level security;
-- Local Supabase service_role parity for the current event authority trigger:
-- rlg_guard_placement_event_authority() checks drivers ... FOR SHARE.
-- PostgreSQL requires UPDATE privilege to acquire this row lock.
-- Grant only in this throwaway fixture; never grant this to anon/authenticated.
grant select, update on public.drivers to service_role;
grant select, insert on public.rlg_businesses to service_role;
create or replace function public.rlg_guard_driver_reward_update()
returns trigger language plpgsql as $body$ begin return new;end $body$;
create or replace function public.rlg_guard_monetization_event_update()
returns trigger language plpgsql as $body$ begin return new;end $body$;
create or replace function public.rlg_guard_referral_update()
returns trigger language plpgsql as $body$ begin return new;end $body$;
create or replace function public.rlg_guard_stripe_settlement_update()
returns trigger language plpgsql as $body$ begin return new;end $body$;
create or replace function public.rlg_guard_stripe_webhook_event_update()
returns trigger language plpgsql as $body$ begin return new;end $body$;
create or replace function public.rlg_guard_transaction_update()
returns trigger language plpgsql as $body$ begin return new;end $body$;
create or replace function public.rlg_prevent_ledger_mutation()
returns trigger language plpgsql as $body$ begin return new;end $body$;
create or replace function public.rlg_set_updated_at()
returns trigger language plpgsql as $body$ begin new.updated_at=now();return new;end $body$;
commit;
