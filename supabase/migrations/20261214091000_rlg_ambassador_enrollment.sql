-- Extend existing driver/referral/reward foundation. No rates or automatic payouts.
begin;
create table if not exists public.rlg_ambassador_enrollments (
 id uuid primary key default gen_random_uuid(),
 driver_id uuid not null unique references public.drivers(id) on delete restrict,
 status text not null default 'pending' check (status in ('pending','approved','suspended','rejected')),
 joined_at timestamptz not null default now(),
 approved_at timestamptz,
 reviewed_at timestamptz,
 agreement_version text,
 agreement_accepted_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.rlg_ambassador_campaign_rules (
 id uuid primary key default gen_random_uuid(),
 campaign_code text not null unique,
 eligibility_event text not null check (eligibility_event in ('verified_passenger_referral','qualified_business_referral','paid_transaction','approved_sponsorship','approved_feedback_milestone')),
 reward_type text not null check (reward_type in ('fixed','commission_share','none')),
 reward_cents bigint check (reward_cents >= 0),
 reward_bps integer check (reward_bps between 0 and 10000),
 agreement_version text not null,
 is_approved boolean not null default false,
 active_from timestamptz,
 active_until timestamptz,
 created_at timestamptz not null default now(),
 check (active_until is null or active_from is null or active_until > active_from),
 check ((reward_type='fixed' and reward_cents is not null and reward_bps is null)
    or (reward_type='commission_share' and reward_bps is not null and reward_cents is null)
    or (reward_type='none' and reward_cents is null and reward_bps is null))
);
-- Prevent an event from being rewarded twice, regardless of webhook replay.
create table if not exists public.rlg_ambassador_reward_claims (
 id uuid primary key default gen_random_uuid(),
 enrollment_id uuid not null references public.rlg_ambassador_enrollments(id) on delete restrict,
 campaign_rule_id uuid not null references public.rlg_ambassador_campaign_rules(id) on delete restrict,
 source_event_key text not null,
 transaction_id uuid references public.rlg_transactions(id) on delete restrict,
 reward_ledger_id uuid unique references public.rlg_driver_reward_ledger(id) on delete restrict,
 status text not null default 'pending' check (status in ('pending','approved','paid','reversed','disputed','rejected')),
 reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 unique(campaign_rule_id,source_event_key)
);
create index if not exists rlg_ambassador_claims_enrollment_idx on public.rlg_ambassador_reward_claims(enrollment_id,created_at desc);
alter table public.rlg_ambassador_enrollments enable row level security;
alter table public.rlg_ambassador_campaign_rules enable row level security;
alter table public.rlg_ambassador_reward_claims enable row level security;
revoke all on public.rlg_ambassador_enrollments,public.rlg_ambassador_campaign_rules,public.rlg_ambassador_reward_claims from anon,authenticated,public;
grant all on public.rlg_ambassador_enrollments,public.rlg_ambassador_campaign_rules,public.rlg_ambassador_reward_claims to service_role;
commit;
