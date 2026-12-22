-- Minimal disposable PostgreSQL fixture for PR #9/#10 placement migration tests.
-- Not a substitute for replaying the real historical Rider Local Guide migrations.
-- Run ONLY in an isolated throwaway PostgreSQL container.
begin;
do $body$
begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin bypassrls;end if;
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
 status text not null default 'new'
   check (status in ('new', 'reviewed', 'rejected')),
 created_at timestamptz not null default now()
);
alter table public.business_intake_leads enable row level security;
revoke all on public.business_intake_leads from public, anon, authenticated;
grant select, insert on public.business_intake_leads to service_role;
grant update (status, reviewed_business_id) on public.business_intake_leads to service_role;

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
