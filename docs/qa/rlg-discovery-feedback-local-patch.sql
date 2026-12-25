-- Disposable local replay only. Apply after tests/db/rlg-pilot-feedback-local-qa.sql.
-- This name is now a read-only projection, never a second feedback store.
begin;
create view public.rlg_discovery_feedback_qa with (security_invoker=true,security_barrier=true) as
select idempotency_key as receipt,test_run_id,business_slug,
 case answers->>'newDiscovery'
   when 'yes' then 'new'
   when 'known_learned' then 'known_learned'
   when 'already_knew' then 'not_this_time'
   when 'no' then 'not_this_time'
 end as novelty,
 answers->>'visitIntent' as intent,occurred_at as created_at
from public.rlg_pilot_feedback
where is_qa=true and kind='passenger' and business_slug is not null;
revoke all on public.rlg_discovery_feedback_qa from public,anon,authenticated,rlg_qa_auditor,service_role;
grant select on public.rlg_discovery_feedback_qa to service_role;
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
