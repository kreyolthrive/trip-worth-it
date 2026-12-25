-- Disposable local PostgreSQL/PostgREST ONLY. Not a hosted migration.
-- Apply after the existing placement and approved-publication QA schema.
begin;
create table if not exists public.rlg_pilot_feedback (
  idempotency_key text primary key check (idempotency_key ~ '^[a-f0-9]{64}$'),
  kind text not null check (kind in ('passenger','driver')),
  business_slug text check (business_slug is null or business_slug ~ '^[a-z0-9][a-z0-9-]{0,99}$'),
  answers jsonb not null check (jsonb_typeof(answers)='object'),
  placement_id uuid not null references public.rlg_vehicle_placements(id) on delete restrict,
  assignment_id uuid not null references public.rlg_vehicle_assignments(id) on delete restrict,
  driver_id uuid not null references public.drivers(id) on delete restrict,
  campaign_code text not null,
  response_week date not null,
  is_qa boolean not null default true check (is_qa),
  test_run_id uuid not null,
  occurred_at timestamptz not null default statement_timestamp(),
  check (kind='passenger' or business_slug is null),
  check (coalesce(case when kind='passenger' then
    answers ?& array['newDiscovery','visitIntent','usefulness','returnIntent'] and
    answers - array['newDiscovery','visitIntent','usefulness','returnIntent'] = '{}'::jsonb and
    answers->>'newDiscovery' in ('yes','known_learned','already_knew','no') and
    answers->>'visitIntent' in ('yes','maybe','no') and
    answers->>'usefulness' in ('very','somewhat','not_useful') and
    answers->>'returnIntent' in ('yes','maybe','no')
  else
    answers ?& array['noticedScans','voluntaryInterest','displayPracticality','continueDisplay','observedCard'] and
    answers - array['noticedScans','voluntaryInterest','displayPracticality','continueDisplay','observedCard'] = '{}'::jsonb and
    answers->>'noticedScans' in ('never','occasionally','frequently','unknown') and
    answers->>'voluntaryInterest' in ('yes','no','unknown') and
    answers->>'displayPracticality' in ('very','somewhat','needs_improvement') and
    answers->>'continueDisplay' in ('yes','maybe','no') and
    answers->>'observedCard' in ('a','b','c','unknown') end,false))
);
create unique index if not exists rlg_feedback_driver_week_unique on public.rlg_pilot_feedback(test_run_id,driver_id,response_week) where kind='driver';
create index if not exists rlg_feedback_report_idx on public.rlg_pilot_feedback(test_run_id,kind,business_slug);
alter table public.rlg_pilot_feedback enable row level security;
revoke all on public.rlg_pilot_feedback from public,anon,authenticated,service_role;
grant select,insert on public.rlg_pilot_feedback to service_role;

create or replace function public.rlg_validate_qa_feedback() returns trigger language plpgsql set search_path=public,pg_temp as $f$
declare p public.rlg_vehicle_placements%rowtype; a public.rlg_vehicle_assignments%rowtype; d public.drivers%rowtype;
begin
  -- Placement-first locking matches the existing placement lifecycle.
  select * into p from public.rlg_vehicle_placements where id=new.placement_id for share;
  if p.id is null or p.status<>'active' or p.metadata->'qa_only' is distinct from 'true'::jsonb or p.campaign_code<>new.campaign_code then raise exception 'QA placement unavailable'; end if;
  select * into a from public.rlg_vehicle_assignments where id=new.assignment_id and placement_id=p.id for share;
  if a.id is null or a.driver_id<>new.driver_id or a.status<>'active' or a.valid_from>statement_timestamp() or (a.valid_until is not null and a.valid_until<=statement_timestamp()) then raise exception 'QA assignment unavailable'; end if;
  select * into d from public.drivers where id=new.driver_id for share;
  if d.id is null or d.status<>'active' then raise exception 'QA driver unavailable'; end if;
  if new.business_slug is not null and not exists(select 1 from public.rlg_public_verified_businesses b where b.slug=new.business_slug) then raise exception 'Business not approved'; end if;
  if new.is_qa is distinct from true or new.response_week <> date_trunc('week',statement_timestamp() at time zone 'UTC')::date then raise exception 'QA response week invalid'; end if;
  new.occurred_at=statement_timestamp();
  return new;
end $f$;
revoke all on function public.rlg_validate_qa_feedback() from public,anon,authenticated;
drop trigger if exists rlg_validate_qa_feedback_before_insert on public.rlg_pilot_feedback;
create trigger rlg_validate_qa_feedback_before_insert before insert on public.rlg_pilot_feedback for each row execute function public.rlg_validate_qa_feedback();
create or replace function public.rlg_qa_feedback_immutable() returns trigger language plpgsql set search_path=public,pg_temp as $f$ begin raise exception 'QA feedback is append-only'; end $f$;
revoke all on function public.rlg_qa_feedback_immutable() from public,anon,authenticated;
drop trigger if exists rlg_qa_feedback_immutable_guard on public.rlg_pilot_feedback;
create trigger rlg_qa_feedback_immutable_guard before update or delete on public.rlg_pilot_feedback for each row execute function public.rlg_qa_feedback_immutable();
commit;
