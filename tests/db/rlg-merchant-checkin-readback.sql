select 'merchant_answers='||case when count(*)=1 and count(*) filter(where business_slug='the-compere-touch' and mentions=3 and visits=2 and inquiries is null and satisfaction=4 and continue_intent='yes' and subscribe_intent='maybe')=1 then 'PASS' else 'FAIL' end from public.rlg_merchant_checkins_qa where test_run_id=:'qa_run_id'::uuid;
select 'merchant_permissions='||case when
 (select relrowsecurity from pg_class where oid='public.rlg_merchant_checkins_qa'::regclass)
 and (select relrowsecurity from pg_class where oid='public.rlg_merchant_checkin_grants_qa'::regclass)
 and not has_table_privilege('anon','public.rlg_merchant_checkins_qa','SELECT')
 and not has_table_privilege('authenticated','public.rlg_merchant_checkin_grants_qa','SELECT')
 and not has_table_privilege('service_role','public.rlg_merchant_checkin_grants_qa','INSERT')
 and not has_table_privilege('service_role','public.rlg_merchant_checkins_qa','UPDATE')
 and not has_table_privilege('service_role','public.rlg_merchant_checkins_qa','DELETE')
 then 'PASS' else 'FAIL' end;
