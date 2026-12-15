-- RLG vehicle-only placement attribution and public listing verification gate.
-- Prepared for review only. Do not apply to the hosted database without owner approval.
begin;

create table if not exists public.rlg_vehicle_placements (
  id uuid primary key default gen_random_uuid(),
  placement_code text not null unique,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  placement_type text not null default 'vehicle' check (placement_type = 'vehicle'),
  campaign_code text not null,
  status text not null default 'suspended' check (status in ('active','suspended','revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  revoked_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  check ((status = 'revoked') = (revoked_at is not null))
);

create table if not exists public.rlg_vehicle_assignments (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.rlg_vehicle_placements(id) on delete restrict,
  driver_id uuid not null references public.drivers(id) on delete restrict,
  vehicle_reference text not null,
  status text not null default 'active' check (status in ('active','ended','suspended','revoked')),
  valid_from timestamptz not null default now(),
  valid_until timestamptz,
  approved_by text not null,
  approval_reference text not null,
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  check (valid_until is null or valid_until > valid_from),
  check ((status = 'active' and ended_at is null) or status <> 'active')
);

create index if not exists rlg_vehicle_assignments_driver_idx on public.rlg_vehicle_assignments(driver_id);
create index if not exists rlg_vehicle_assignments_placement_validity_idx on public.rlg_vehicle_assignments(placement_id, valid_from desc, valid_until);

-- One currently active assignment per placement. Historical ended rows are immutable evidence.
create unique index if not exists rlg_vehicle_assignments_one_active_idx
  on public.rlg_vehicle_assignments(placement_id) where status = 'active';

create table if not exists public.rlg_placement_events (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.rlg_vehicle_placements(id) on delete restrict,
  assignment_id uuid not null references public.rlg_vehicle_assignments(id) on delete restrict,
  driver_id uuid not null references public.drivers(id) on delete restrict,
  campaign_code text not null,
  event_type text not null check (event_type in ('raw_scan','qualified_visit','listing_view','business_action_click')),
  business_slug text,
  idempotency_key text not null unique,
  is_qa boolean not null default false,
  test_run_id uuid,
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  check ((is_qa and test_run_id is not null) or (not is_qa and test_run_id is null))
);
create index if not exists rlg_placement_events_placement_time_idx on public.rlg_placement_events(placement_id, occurred_at desc);
create index if not exists rlg_placement_events_driver_time_idx on public.rlg_placement_events(driver_id, occurred_at desc);
create index if not exists rlg_placement_events_business_time_idx on public.rlg_placement_events(business_slug, occurred_at desc) where business_slug is not null;
create index if not exists rlg_placement_events_nonqa_time_idx on public.rlg_placement_events(occurred_at desc) where is_qa = false;

-- Serialize concurrent assignment changes for one placement, then reject any overlapping
-- validity windows. The partial unique index is a second guard for active rows.
create or replace function public.rlg_validate_vehicle_assignment_window()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.placement_id::text, 0));
  if exists (
    select 1 from public.rlg_vehicle_assignments a
    where a.placement_id = new.placement_id
      and a.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
      and tstzrange(a.valid_from, coalesce(a.valid_until, 'infinity'::timestamptz), '[)')
          && tstzrange(new.valid_from, coalesce(new.valid_until, 'infinity'::timestamptz), '[)')
      and a.status in ('active','ended','suspended')
      and new.status in ('active','ended','suspended')
  ) then
    raise exception 'Vehicle placement assignment validity windows cannot overlap';
  end if;
  return new;
end $$;
drop trigger if exists rlg_vehicle_assignment_window_guard on public.rlg_vehicle_assignments;
create trigger rlg_vehicle_assignment_window_guard
before insert or update of placement_id, valid_from, valid_until, status
on public.rlg_vehicle_assignments
for each row execute function public.rlg_validate_vehicle_assignment_window();

-- Assignment identifiers/approval evidence can never be rewritten. A current
-- assignment may be closed exactly once; a closed assignment cannot be reopened.
create or replace function public.rlg_guard_vehicle_assignment_history()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op <> 'UPDATE' then return new; end if;
  if old.status <> 'active' then
    raise exception 'Historical vehicle assignment is immutable';
  end if;
  if (to_jsonb(new) - array['status','valid_until','ended_at'])
     <> (to_jsonb(old) - array['status','valid_until','ended_at'])) then
    raise exception 'Vehicle assignment identity and approval are immutable';
  end if;
  if new.status not in ('ended','suspended','revoked') or new.ended_at is null
     or new.ended_at < old.valid_from
     or new.valid_until is null or new.valid_until <> new.ended_at then
    raise exception 'Assignment must close at a valid end time';
  end if;
  return new;
end $$;
drop trigger if exists rlg_vehicle_assignment_history_guard on public.rlg_vehicle_assignments;
create trigger rlg_vehicle_assignment_history_guard
before update on public.rlg_vehicle_assignments
for each row execute function public.rlg_guard_vehicle_assignment_history();

-- A child event cannot assert another driver's identity or an unapproved
-- assignment, even if submitted using a service-role key. This is defensive
-- validation, not proof that the QR was physically displayed in a vehicle.
create or replace function public.rlg_validate_placement_event()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare a public.rlg_vehicle_assignments%rowtype;
declare p public.rlg_vehicle_placements%rowtype;
begin
  if new.is_qa is distinct from true or new.test_run_id is null then
    raise exception 'Only isolated QA placement events are permitted';
  end if;
  select * into a from public.rlg_vehicle_assignments
    where id=new.assignment_id for share;
  select * into p from public.rlg_vehicle_placements
    where id=new.placement_id for share;
  if a.id is null or p.id is null or a.placement_id <> p.id
    or a.driver_id <> new.driver_id or p.campaign_code <> new.campaign_code
    or a.status <> 'active' or p.status <> 'active'
    or a.valid_from > statement_timestamp()
    or (a.valid_until is not null and a.valid_until <= statement_timestamp())
    or not exists(select 1 from public.drivers d
                  where d.id=a.driver_id and d.status='active') then
    raise exception 'Invalid current placement event authority';
  end if;
  if new.event_type='business_action_click' and
     (new.business_slug is null or not exists(
       select 1 from public.rlg_businesses b where b.slug=new.business_slug and b.is_active=true)) then
    raise exception 'Business action needs a current published business';
  end if;
  return new;
end $$;
drop trigger if exists rlg_placement_event_authority_guard on public.rlg_placement_events;
create trigger rlg_placement_event_authority_guard before insert
on public.rlg_placement_events for each row execute function public.rlg_validate_placement_event();

-- Preserve append-only attribution evidence. No edits or deletions of events.
create or replace function public.rlg_guard_placement_event_mutation()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'Placement evidence is append-only';
end $$;
drop trigger if exists rlg_placement_event_mutation_guard on public.rlg_placement_events;
create trigger rlg_placement_event_mutation_guard
before update or delete on public.rlg_placement_events
for each row execute function public.rlg_guard_placement_event_mutation();

-- Operator actions are separate from passenger events and cannot earn rewards.
create table if not exists public.rlg_placement_admin_audit (
 id uuid primary key default gen_random_uuid(),
 request_key uuid not null unique,
 placement_id uuid not null references public.rlg_vehicle_placements(id) on delete restrict,
 assignment_id uuid references public.rlg_vehicle_assignments(id) on delete restrict,
 action text not null check (action in ('issue','revoke','replace')),
 actor text not null,
 approval_reference text not null,
 occurred_at timestamptz not null default now()
);
alter table public.rlg_placement_admin_audit enable row level security;
revoke all on public.rlg_placement_admin_audit from public,anon,authenticated;
grant select,insert on public.rlg_placement_admin_audit to service_role;

create or replace function public.rlg_admin_issue_qa_placement(
 p_request_key uuid, p_driver_id uuid, p_token_hash text,
 p_campaign text, p_vehicle_reference text, p_actor text, p_approval_reference text
) returns jsonb language plpgsql security definer
set search_path=public,pg_temp as $
declare v_p uuid; v_a uuid;
begin
 if p_request_key is null or p_driver_id is null or
    p_token_hash !~ '^[a-f0-9]{64}
create table if not exists public.rlg_business_verification_evidence (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.rlg_businesses(id) on delete restrict,
  source_type text not null check (source_type in ('official_website','government_registry','direct_owner_confirmation','reliable_directory','other')),
  source_reference text not null,
  evidence_summary text not null,
  reviewed_by text not null,
  reviewed_at timestamptz not null default now(),
  status text not null check (status in ('approved','rejected','needs_review')),
  created_at timestamptz not null default now()
);
create index if not exists rlg_business_verification_business_status_idx
  on public.rlg_business_verification_evidence(business_id, status, reviewed_at desc);

create or replace view public.rlg_public_verified_businesses
with (security_invoker = true, security_barrier = true) as
select b.id, b.slug, b.business_name, b.category, b.description,
       b.neighborhood, b.city, b.state, b.website, b.image_url, b.logo_url,
       b.rating, b.price_tier, b.participation_tier
from public.rlg_businesses b
where b.is_active = true
  and exists (
    select 1 from public.rlg_business_verification_evidence e
    where e.business_id = b.id and e.status = 'approved'
  );

-- All new authority tables are server-only. No browser write or read privileges.
alter table public.rlg_vehicle_placements enable row level security;
alter table public.rlg_vehicle_assignments enable row level security;
alter table public.rlg_placement_events enable row level security;
alter table public.rlg_business_verification_evidence enable row level security;

revoke all on public.rlg_vehicle_placements, public.rlg_vehicle_assignments,
  public.rlg_placement_events, public.rlg_business_verification_evidence
  from public, anon, authenticated;
grant select, insert, update on public.rlg_vehicle_placements,
  public.rlg_vehicle_assignments, public.rlg_placement_events,
  public.rlg_business_verification_evidence to service_role;

revoke all on public.rlg_public_verified_businesses from public, anon, authenticated;
-- The invoker view must not bypass the source table's RLS. Keep it
-- service-only until an independently reviewed public RLS policy exists.
grant select on public.rlg_public_verified_businesses to service_role;

revoke all on function public.rlg_validate_vehicle_assignment_window() from public, anon, authenticated;
grant execute on function public.rlg_validate_vehicle_assignment_window() to service_role;

revoke all on function public.rlg_guard_vehicle_assignment_history() from public, anon, authenticated;
revoke all on function public.rlg_validate_placement_event() from public, anon, authenticated;
revoke all on function public.rlg_guard_placement_event_mutation() from public, anon, authenticated;
grant execute on function public.rlg_guard_vehicle_assignment_history() to service_role;
grant execute on function public.rlg_validate_placement_event() to service_role;
grant execute on function public.rlg_guard_placement_event_mutation() to service_role;

-- Harden the eight previously identified trigger functions without replacing their bodies.
alter function public.rlg_guard_driver_reward_update() set search_path = public, pg_temp;
alter function public.rlg_guard_monetization_event_update() set search_path = public, pg_temp;
alter function public.rlg_guard_referral_update() set search_path = public, pg_temp;
alter function public.rlg_guard_stripe_settlement_update() set search_path = public, pg_temp;
alter function public.rlg_guard_stripe_webhook_event_update() set search_path = public, pg_temp;
alter function public.rlg_guard_transaction_update() set search_path = public, pg_temp;
alter function public.rlg_prevent_ledger_mutation() set search_path = public, pg_temp;
alter function public.rlg_set_updated_at() set search_path = public, pg_temp;

commit;
 or
    p_campaign !~ '^[a-z0-9][a-z0-9_-]{0,79}
create table if not exists public.rlg_business_verification_evidence (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.rlg_businesses(id) on delete restrict,
  source_type text not null check (source_type in ('official_website','government_registry','direct_owner_confirmation','reliable_directory','other')),
  source_reference text not null,
  evidence_summary text not null,
  reviewed_by text not null,
  reviewed_at timestamptz not null default now(),
  status text not null check (status in ('approved','rejected','needs_review')),
  created_at timestamptz not null default now()
);
create index if not exists rlg_business_verification_business_status_idx
  on public.rlg_business_verification_evidence(business_id, status, reviewed_at desc);

create or replace view public.rlg_public_verified_businesses
with (security_invoker = true, security_barrier = true) as
select b.id, b.slug, b.business_name, b.category, b.description,
       b.neighborhood, b.city, b.state, b.website, b.image_url, b.logo_url,
       b.rating, b.price_tier, b.participation_tier
from public.rlg_businesses b
where b.is_active = true
  and exists (
    select 1 from public.rlg_business_verification_evidence e
    where e.business_id = b.id and e.status = 'approved'
  );

-- All new authority tables are server-only. No browser write or read privileges.
alter table public.rlg_vehicle_placements enable row level security;
alter table public.rlg_vehicle_assignments enable row level security;
alter table public.rlg_placement_events enable row level security;
alter table public.rlg_business_verification_evidence enable row level security;

revoke all on public.rlg_vehicle_placements, public.rlg_vehicle_assignments,
  public.rlg_placement_events, public.rlg_business_verification_evidence
  from public, anon, authenticated;
grant select, insert, update on public.rlg_vehicle_placements,
  public.rlg_vehicle_assignments, public.rlg_placement_events,
  public.rlg_business_verification_evidence to service_role;

revoke all on public.rlg_public_verified_businesses from public, anon, authenticated;
-- The invoker view must not bypass the source table's RLS. Keep it
-- service-only until an independently reviewed public RLS policy exists.
grant select on public.rlg_public_verified_businesses to service_role;

revoke all on function public.rlg_validate_vehicle_assignment_window() from public, anon, authenticated;
grant execute on function public.rlg_validate_vehicle_assignment_window() to service_role;

revoke all on function public.rlg_guard_vehicle_assignment_history() from public, anon, authenticated;
revoke all on function public.rlg_validate_placement_event() from public, anon, authenticated;
revoke all on function public.rlg_guard_placement_event_mutation() from public, anon, authenticated;
grant execute on function public.rlg_guard_vehicle_assignment_history() to service_role;
grant execute on function public.rlg_validate_placement_event() to service_role;
grant execute on function public.rlg_guard_placement_event_mutation() to service_role;

-- Harden the eight previously identified trigger functions without replacing their bodies.
alter function public.rlg_guard_driver_reward_update() set search_path = public, pg_temp;
alter function public.rlg_guard_monetization_event_update() set search_path = public, pg_temp;
alter function public.rlg_guard_referral_update() set search_path = public, pg_temp;
alter function public.rlg_guard_stripe_settlement_update() set search_path = public, pg_temp;
alter function public.rlg_guard_stripe_webhook_event_update() set search_path = public, pg_temp;
alter function public.rlg_guard_transaction_update() set search_path = public, pg_temp;
alter function public.rlg_prevent_ledger_mutation() set search_path = public, pg_temp;
alter function public.rlg_set_updated_at() set search_path = public, pg_temp;

commit;
 or
    length(trim(coalesce(p_vehicle_reference,''))) not between 3 and 100 or
    length(trim(coalesce(p_actor,''))) not between 3 and 100 or
    length(trim(coalesce(p_approval_reference,''))) not between 3 and 160 then
   raise exception 'Invalid placement issuance request';
 end if;
 if exists(select 1 from public.rlg_placement_admin_audit where request_key=p_request_key) then
   raise exception 'Placement request was already processed; original QR secret is not retrievable';
 end if;
 if not exists(select 1 from public.drivers d where d.id=p_driver_id and d.status='active') then
   raise exception 'Driver is not approved and active';
 end if;
 insert into public.rlg_vehicle_placements
  (placement_code,token_hash,campaign_code,status,metadata)
 values ('qa-'||gen_random_uuid()::text,p_token_hash,p_campaign,'active',
         jsonb_build_object('qa_only',true))
 returning id into v_p;
 insert into public.rlg_vehicle_assignments
  (placement_id,driver_id,vehicle_reference,approved_by,approval_reference,status)
 values (v_p,p_driver_id,trim(p_vehicle_reference),trim(p_actor),
         trim(p_approval_reference),'active')
 returning id into v_a;
 insert into public.rlg_placement_admin_audit
  (request_key,placement_id,assignment_id,action,actor,approval_reference)
 values (p_request_key,v_p,v_a,'issue',trim(p_actor),trim(p_approval_reference));
 return jsonb_build_object('placement_id',v_p,'assignment_id',v_a,'status','active');
end $;
revoke all on function public.rlg_admin_issue_qa_placement(uuid,uuid,text,text,text,text,text)
 from public,anon,authenticated;
grant execute on function public.rlg_admin_issue_qa_placement(uuid,uuid,text,text,text,text,text)
 to service_role;

create or replace function public.rlg_admin_revoke_qa_placement(
 p_request_key uuid,p_placement_id uuid,p_actor text,p_approval_reference text
) returns jsonb language plpgsql security definer
set search_path=public,pg_temp as $
declare v_p public.rlg_vehicle_placements%rowtype; v_a uuid; v_at timestamptz;
begin
 if p_request_key is null or p_placement_id is null or
  length(trim(coalesce(p_actor,''))) not between 3 and 100 or
  length(trim(coalesce(p_approval_reference,''))) not between 3 and 160 then
  raise exception 'Invalid revoke request';
 end if;
 if exists(select 1 from public.rlg_placement_admin_audit where request_key=p_request_key) then
   raise exception 'Operator request replay';
 end if;
 select * into v_p from public.rlg_vehicle_placements
  where id=p_placement_id for update;
 if v_p.id is null or v_p.metadata->>'qa_only' is distinct from 'true'
   or v_p.status <> 'active' then raise exception 'QA placement not active'; end if;
 v_at=statement_timestamp();
 select id into v_a from public.rlg_vehicle_assignments
  where placement_id=p_placement_id and status='active' for update;
 if v_a is not null then
   update public.rlg_vehicle_assignments set status='revoked',
     valid_until=v_at,ended_at=v_at where id=v_a;
 end if;
 update public.rlg_vehicle_placements set status='revoked',revoked_at=v_at,
   updated_at=v_at where id=p_placement_id;
 insert into public.rlg_placement_admin_audit
  (request_key,placement_id,assignment_id,action,actor,approval_reference)
 values (p_request_key,p_placement_id,v_a,'revoke',trim(p_actor),trim(p_approval_reference));
 return jsonb_build_object('placement_id',p_placement_id,'status','revoked');
end $;
revoke all on function public.rlg_admin_revoke_qa_placement(uuid,uuid,text,text)
 from public,anon,authenticated;
grant execute on function public.rlg_admin_revoke_qa_placement(uuid,uuid,text,text)
 to service_role;

-- Reassignment keeps the opaque QR token but terminates the prior driver
-- authority atomically. Old signed cookies fail the fresh assignment check.
create or replace function public.rlg_admin_replace_qa_assignment(
 p_request_key uuid,p_placement_id uuid,p_driver_id uuid,
 p_vehicle_reference text,p_actor text,p_approval_reference text
) returns jsonb language plpgsql security definer
set search_path=public,pg_temp as $
declare v_p public.rlg_vehicle_placements%rowtype;
 v_old public.rlg_vehicle_assignments%rowtype;
 v_new uuid; v_at timestamptz;
begin
 if p_request_key is null or p_placement_id is null or p_driver_id is null or
  length(trim(coalesce(p_vehicle_reference,''))) not between 3 and 100 or
  length(trim(coalesce(p_actor,''))) not between 3 and 100 or
  length(trim(coalesce(p_approval_reference,''))) not between 3 and 160 then
  raise exception 'Invalid reassignment request';
 end if;
 if exists(select 1 from public.rlg_placement_admin_audit where request_key=p_request_key) then
  raise exception 'Operator request replay';
 end if;
 select * into v_p from public.rlg_vehicle_placements where id=p_placement_id for update;
 if v_p.id is null or v_p.status <> 'active' or
  v_p.metadata->>'qa_only' is distinct from 'true' then
  raise exception 'QA placement is not active';
 end if;
 if not exists(select 1 from public.drivers where id=p_driver_id and status='active') then
  raise exception 'Replacement driver not active';
 end if;
 select * into v_old from public.rlg_vehicle_assignments
  where placement_id=p_placement_id and status='active' for update;
 if v_old.id is null then raise exception 'There is no active assignment to replace';end if;
 v_at=statement_timestamp();
 update public.rlg_vehicle_assignments
 set status='ended',valid_until=v_at,ended_at=v_at where id=v_old.id;
 insert into public.rlg_vehicle_assignments
  (placement_id,driver_id,vehicle_reference,approved_by,approval_reference,
   valid_from,status)
 values (p_placement_id,p_driver_id,trim(p_vehicle_reference),
         trim(p_actor),trim(p_approval_reference),v_at,'active')
 returning id into v_new;
 insert into public.rlg_placement_admin_audit
 (request_key,placement_id,assignment_id,action,actor,approval_reference)
 values (p_request_key,p_placement_id,v_new,'replace',
         trim(p_actor),trim(p_approval_reference));
 return jsonb_build_object('placement_id',p_placement_id,'assignment_id',v_new,
                           'status','reassigned');
end $;
revoke all on function public.rlg_admin_replace_qa_assignment(uuid,uuid,text,text,text,text)
 from public,anon,authenticated;
grant execute on function public.rlg_admin_replace_qa_assignment(uuid,uuid,text,text,text,text)
 to service_role;

-- Verification evidence is separate from the legacy is_verified boolean.
create table if not exists public.rlg_business_verification_evidence (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.rlg_businesses(id) on delete restrict,
  source_type text not null check (source_type in ('official_website','government_registry','direct_owner_confirmation','reliable_directory','other')),
  source_reference text not null,
  evidence_summary text not null,
  reviewed_by text not null,
  reviewed_at timestamptz not null default now(),
  status text not null check (status in ('approved','rejected','needs_review')),
  created_at timestamptz not null default now()
);
create index if not exists rlg_business_verification_business_status_idx
  on public.rlg_business_verification_evidence(business_id, status, reviewed_at desc);

create or replace view public.rlg_public_verified_businesses
with (security_invoker = true, security_barrier = true) as
select b.id, b.slug, b.business_name, b.category, b.description,
       b.neighborhood, b.city, b.state, b.website, b.image_url, b.logo_url,
       b.rating, b.price_tier, b.participation_tier
from public.rlg_businesses b
where b.is_active = true
  and exists (
    select 1 from public.rlg_business_verification_evidence e
    where e.business_id = b.id and e.status = 'approved'
  );

-- All new authority tables are server-only. No browser write or read privileges.
alter table public.rlg_vehicle_placements enable row level security;
alter table public.rlg_vehicle_assignments enable row level security;
alter table public.rlg_placement_events enable row level security;
alter table public.rlg_business_verification_evidence enable row level security;

revoke all on public.rlg_vehicle_placements, public.rlg_vehicle_assignments,
  public.rlg_placement_events, public.rlg_business_verification_evidence
  from public, anon, authenticated;
grant select, insert, update on public.rlg_vehicle_placements,
  public.rlg_vehicle_assignments, public.rlg_placement_events,
  public.rlg_business_verification_evidence to service_role;

revoke all on public.rlg_public_verified_businesses from public, anon, authenticated;
-- The invoker view must not bypass the source table's RLS. Keep it
-- service-only until an independently reviewed public RLS policy exists.
grant select on public.rlg_public_verified_businesses to service_role;

revoke all on function public.rlg_validate_vehicle_assignment_window() from public, anon, authenticated;
grant execute on function public.rlg_validate_vehicle_assignment_window() to service_role;

revoke all on function public.rlg_guard_vehicle_assignment_history() from public, anon, authenticated;
revoke all on function public.rlg_validate_placement_event() from public, anon, authenticated;
revoke all on function public.rlg_guard_placement_event_mutation() from public, anon, authenticated;
grant execute on function public.rlg_guard_vehicle_assignment_history() to service_role;
grant execute on function public.rlg_validate_placement_event() to service_role;
grant execute on function public.rlg_guard_placement_event_mutation() to service_role;

-- Harden the eight previously identified trigger functions without replacing their bodies.
alter function public.rlg_guard_driver_reward_update() set search_path = public, pg_temp;
alter function public.rlg_guard_monetization_event_update() set search_path = public, pg_temp;
alter function public.rlg_guard_referral_update() set search_path = public, pg_temp;
alter function public.rlg_guard_stripe_settlement_update() set search_path = public, pg_temp;
alter function public.rlg_guard_stripe_webhook_event_update() set search_path = public, pg_temp;
alter function public.rlg_guard_transaction_update() set search_path = public, pg_temp;
alter function public.rlg_prevent_ledger_mutation() set search_path = public, pg_temp;
alter function public.rlg_set_updated_at() set search_path = public, pg_temp;

commit;
