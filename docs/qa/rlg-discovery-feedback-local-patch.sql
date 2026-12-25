-- Disposable QA only. This is NOT a hosted migration or production release.
begin;
create table public.rlg_discovery_feedback_qa (
  receipt text primary key check (receipt ~ '^[a-f0-9]{64}$'),
  test_run_id uuid not null,
  business_slug text not null check (business_slug ~ '^[a-z0-9][a-z0-9-]{0,99}$'),
  novelty text check (novelty in ('new','known_learned','not_this_time')),
  intent text check (intent in ('yes','maybe','no')),
  created_at timestamptz not null default now(),
  check (novelty is not null or intent is not null)
);
alter table public.rlg_discovery_feedback_qa enable row level security;
revoke all on public.rlg_discovery_feedback_qa from public, anon, authenticated, rlg_qa_auditor, service_role;
grant select, insert on public.rlg_discovery_feedback_qa to service_role;
create index on public.rlg_discovery_feedback_qa(test_run_id);
create view public.rlg_discovery_feedback_summary_qa with (security_invoker = true) as
select test_run_id, count(*) as responses,
 count(novelty) as novelty_answered,
 count(*) filter (where novelty='new') as new_business,
 count(*) filter (where novelty='known_learned') as known_learned,
 count(*) filter (where novelty='not_this_time') as not_this_time,
 count(intent) as intent_answered,
 count(*) filter (where intent='yes') as intent_yes,
 count(*) filter (where intent='maybe') as intent_maybe,
 count(*) filter (where intent='no') as intent_no
from public.rlg_discovery_feedback_qa group by test_run_id;
revoke all on public.rlg_discovery_feedback_summary_qa from public, anon, authenticated, rlg_qa_auditor, service_role;
grant select on public.rlg_discovery_feedback_summary_qa to service_role;
commit;
