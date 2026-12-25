-- Disposable local replay only. Read-only summary of the canonical QA evidence.
-- No second survey table, no real customer identity, no financial inference.
begin;
create or replace view public.rlg_pilot_impact_qa
with (security_invoker = true, security_barrier = true) as
with observations as (
  select test_run_id,
         case when kind='driver' then 'driver'
              when business_slug is null then 'guide' else 'business' end as scope,
         business_slug, 'feedback'::text as observation, answers
  from public.rlg_pilot_feedback
  where is_qa=true and test_run_id is not null
  union all
  select test_run_id,
         case when event_type='raw_scan' then 'guide' else 'business' end as scope,
         case when event_type='raw_scan' then null::text else business_slug end,
         event_type, null::jsonb
  from public.rlg_placement_events
  where is_qa=true and test_run_id is not null
    and (event_type='raw_scan' or (event_type='business_action_click' and business_slug is not null))
)
select test_run_id, scope, business_slug,
       count(*) filter (where observation='feedback') as responses,
       count(*) filter (where observation='feedback' and answers->>'newDiscovery'='yes') as new_discoveries,
       count(*) filter (where observation='feedback' and answers->>'newDiscovery'='known_learned') as known_learned,
       count(*) filter (where observation='feedback' and answers->>'newDiscovery'='already_knew') as already_knew,
       count(*) filter (where observation='feedback' and answers->>'newDiscovery'='no') as not_this_time,
       count(*) filter (where observation='feedback' and answers->>'visitIntent'='yes') as visit_yes,
       count(*) filter (where observation='feedback' and answers->>'visitIntent'='maybe') as visit_maybe,
       count(*) filter (where observation='feedback' and answers->>'visitIntent'='no') as visit_no,
       count(*) filter (where observation='feedback' and answers->>'usefulness'='very') as very_useful,
       count(*) filter (where observation='feedback' and answers->>'returnIntent'='yes') as would_return,
       count(*) filter (where observation='feedback' and answers->>'voluntaryInterest'='yes') as driver_interest,
       count(*) filter (where observation='feedback' and answers->>'continueDisplay'='yes') as driver_continue,
       count(*) filter (where observation='feedback' and answers->>'displayPracticality'='needs_improvement') as driver_improvement,
       count(*) filter (where observation='raw_scan') as raw_scans,
       count(*) filter (where observation='business_action_click') as outbound_clicks
from observations
group by test_run_id,scope,business_slug;
revoke all on public.rlg_pilot_impact_qa from public, anon, authenticated, service_role, rlg_qa_auditor;
grant select on public.rlg_pilot_impact_qa to service_role;
commit;
