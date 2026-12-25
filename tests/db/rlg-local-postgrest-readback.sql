-- Independent PostgreSQL readback after the successful HTTP journey.
-- Run only against the ephemeral database created by run-local-postgrest-e2e.sh.
-- The shell supplies the generated QA run UUID through psql -v.
-- Output only assertion labels and booleans, never identifiers, proof or tokens.
with run_events as (
  select * from public.rlg_placement_events where test_run_id = :'qa_run_id'::uuid
), run_feedback as (
  select * from public.rlg_discovery_feedback_qa where test_run_id = :'qa_run_id'::uuid
), expected_drivers(driver_id, terminal_status) as (
  values ('11111111-1111-4111-8111-111111111111'::uuid, 'ended'),
         ('22222222-2222-4222-8222-222222222222'::uuid, 'revoked')
), checks as (
  select 1 as n, 'placement_events' as label,
    (select count(*) = 4 and count(distinct placement_id) = 1
      and count(distinct assignment_id) = 2
      and count(distinct driver_id) = 2
      and count(*) filter (where event_type='raw_scan' and business_slug is null) = 2
      and count(*) filter (where event_type='business_action_click' and business_slug='the-compere-touch') = 2
      and bool_and(is_qa)
     from run_events) and (select count(*) = 4 from public.rlg_placement_events) as passed
  union all
  select 2, 'assignment_history',
    (select count(*) = 2 and bool_and(a.status = d.terminal_status and a.ended_at is not null and a.valid_until is not null)
     from public.rlg_vehicle_assignments a join expected_drivers d using (driver_id))
    and (select count(*) = 2 from public.rlg_vehicle_assignments)
    and not exists (
      select 1 from run_events e
      left join public.rlg_vehicle_assignments a on a.id=e.assignment_id
      where a.id is null or a.driver_id <> e.driver_id or a.placement_id <> e.placement_id
    )
    and not exists (
      select 1 from expected_drivers d
      where (select count(*) from run_events e where e.driver_id=d.driver_id and e.event_type='raw_scan') <> 1
         or (select count(*) from run_events e where e.driver_id=d.driver_id and e.event_type='business_action_click') <> 1
    )
  union all
  select 3, 'revoked_placement',
    (select count(*) = 1 and bool_and(status='revoked' and revoked_at is not null and metadata->>'qa_only'='true')
     from public.rlg_vehicle_placements)
    and not exists (select 1 from public.rlg_vehicle_assignments where status='active')
  union all
  select 4, 'operator_lifecycle_audit',
    (select count(*) = 3
       and count(*) filter (where action='issue') = 1
       and count(*) filter (where action='replace') = 1
       and count(*) filter (where action='revoke') = 1
     from public.rlg_placement_admin_audit)
  union all
  select 5, 'feedback_answers',
    (select count(*) = 2 and count(distinct receipt) = 2
       and count(*) filter (where novelty='new' and intent='yes' and business_slug='the-compere-touch') = 1
       and count(*) filter (where novelty='known_learned' and intent='maybe' and business_slug='the-compere-touch') = 1
     from run_feedback)
    and (select count(*) = 2 from public.rlg_discovery_feedback_qa)
  union all
  select 6, 'feedback_denominators',
    (select count(*) = 1 and bool_and(responses=2 and novelty_answered=2 and new_business=1
      and known_learned=1 and not_this_time=0 and intent_answered=2
      and intent_yes=1 and intent_maybe=1 and intent_no=0)
     from public.rlg_discovery_feedback_summary_qa where test_run_id=:'qa_run_id'::uuid)
  union all
  select 7, 'no_public_feedback_access',
    not has_table_privilege('anon','public.rlg_discovery_feedback_qa','INSERT')
    and not has_table_privilege('anon','public.rlg_discovery_feedback_qa','SELECT')
    and not has_table_privilege('authenticated','public.rlg_discovery_feedback_qa','INSERT')
    and not has_table_privilege('authenticated','public.rlg_discovery_feedback_summary_qa','SELECT')
    and not has_table_privilege('service_role','public.rlg_discovery_feedback_qa','UPDATE')
    and not has_table_privilege('service_role','public.rlg_discovery_feedback_qa','DELETE')
  union all
  select 8, 'canonical_feedback',
    (select relkind='v' from pg_class where oid='public.rlg_discovery_feedback_qa'::regclass)
    and (select count(*)=5
      and count(*) filter(where kind='passenger' and business_slug is null)=1
      and count(*) filter(where kind='passenger' and business_slug='the-compere-touch')=2
      and count(*) filter(where kind='driver')=2
      and count(distinct idempotency_key)=5 and bool_and(is_qa)
      from public.rlg_pilot_feedback where test_run_id=:'qa_run_id'::uuid)
    and not exists (
      select 1 from public.rlg_pilot_feedback f
      left join public.rlg_vehicle_assignments a on a.id=f.assignment_id
      where f.test_run_id=:'qa_run_id'::uuid and
        (a.id is null or a.driver_id<>f.driver_id or a.placement_id<>f.placement_id)
    )
    and not has_table_privilege('service_role','public.rlg_discovery_feedback_qa','INSERT')
    and not has_table_privilege('service_role','public.rlg_pilot_feedback','UPDATE')
    and not has_table_privilege('service_role','public.rlg_pilot_feedback','DELETE')
)
select label || '=' || case when passed is true then 'PASS' else 'FAIL' end
from checks order by n;
