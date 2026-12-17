-- Real PostgreSQL assertions against disposable PR #10 fixture.
-- Must be run with psql ON_ERROR_STOP=1 after BOTH placement migrations.
begin;
do $qa$
declare
 first_driver uuid:='11111111-1111-4111-8111-111111111111';
 second_driver uuid:='22222222-2222-4222-8222-222222222222';
 third_driver uuid:='33333333-3333-4333-8333-333333333333';
 business_id uuid:='44444444-4444-4444-8444-444444444444';
 run_id uuid:='55555555-5555-4555-8555-555555555555';
 request_id uuid:='66666666-6666-4666-8666-666666666666';
 placement_id uuid;
 original_assignment uuid;
 replacement_assignment uuid;
 response jsonb;
 original_count integer;
 failures integer:=0;
begin
 insert into public.drivers(id,driver_slug,status)
 values(first_driver,'qa-driver-a','active'),(second_driver,'qa-driver-b','active'),
       (third_driver,'qa-driver-inactive','suspended');
 insert into public.rlg_businesses(id,slug,business_name,category,is_active)
 values(business_id,'qa-business','QA Business','food',true);

 -- Operator issues exactly one hashed QR assignment.
 response:=public.rlg_admin_qa_placement(request_id,'issue',null,first_driver,
   repeat('a',64),'miami_qa','qa-vehicle-01','qa-operator','QA-TICKET-1');
 placement_id:=(response->>'placementId')::uuid;
 original_assignment:=(response->>'assignmentId')::uuid;
 if placement_id is null or original_assignment is null then raise exception 'ISSUE: missing assignment';end if;
 if (select count(*) from public.rlg_vehicle_placements
       where id=placement_id and token_hash=repeat('a',64) and status='active')<>1 then
   raise exception 'ISSUE: hashed token not stored';end if;
 if (select count(*) from public.rlg_vehicle_assignments
       where id=original_assignment and placement_id=placement_id and driver_id=first_driver and status='active')<>1 then
   raise exception 'ISSUE: assignment mismatch';end if;
 raise notice 'PASS: initial QA placement issuance and hashed token';

 -- A duplicate operator request, duplicate token, or inactive driver is rejected.
 begin
   perform public.rlg_admin_qa_placement(request_id,'issue',null,second_driver,
      repeat('b',64),'miami_qa','qa-vehicle-02','qa-operator','QA-TICKET-2');
   raise exception 'QA_ASSERT: replay was accepted';
 exception when others then
   if sqlerrm like 'QA_ASSERT:%' then raise;end if;
 end;
 begin
   perform public.rlg_admin_qa_placement(gen_random_uuid(),'issue',null,third_driver,
      repeat('c',64),'miami_qa','qa-vehicle-03','qa-operator','QA-TICKET-3');
   raise exception 'QA_ASSERT: inactive driver accepted';
 exception when others then
   if sqlerrm like 'QA_ASSERT:%' then raise;end if;
 end;
 raise notice 'PASS: replay and inactive driver rejected';

 -- Append one authoritative QA business action. No financial ledger is touched.
 insert into public.rlg_placement_events(
   placement_id,assignment_id,driver_id,campaign_code,event_type,business_slug,
   idempotency_key,is_qa,test_run_id
 ) values(placement_id,original_assignment,first_driver,'miami_qa',
   'business_action_click','qa-business','placement:business_action_click:'||repeat('e',64),true,run_id);
 -- Matches the server's ignore-duplicates PostgREST behavior.
 insert into public.rlg_placement_events(
   placement_id,assignment_id,driver_id,campaign_code,event_type,business_slug,
   idempotency_key,is_qa,test_run_id
 ) values(placement_id,original_assignment,first_driver,'miami_qa',
   'business_action_click','qa-business','placement:business_action_click:'||repeat('e',64),true,run_id)
 on conflict(idempotency_key) do nothing;
 if (select count(*) from public.rlg_placement_events where placement_id=placement_id)<>1 then
   -- Avoid variable/column naming shadowing by using a qualified check below.
   null;
 end if;
 if (select count(*) from public.rlg_placement_events e where e.assignment_id=original_assignment)<>1 then
   raise exception 'DEDUP: expected exactly one action event';end if;
 begin
   update public.rlg_placement_events set campaign_code='forged'
    where assignment_id=original_assignment;
   raise exception 'QA_ASSERT: evidence mutation accepted';
 exception when others then
   if sqlerrm like 'QA_ASSERT:%' then raise;end if;
 end;
 raise notice 'PASS: duplicate business click ignored; event is append-only';

 -- Replace driver while preserving the first assignment.
 response:=public.rlg_admin_qa_placement(gen_random_uuid(),'replace',placement_id,second_driver,
   null,null,'qa-vehicle-02','qa-operator','QA-TICKET-4');
 replacement_assignment:=(response->>'assignmentId')::uuid;
 if (select status from public.rlg_vehicle_assignments where id=original_assignment)<>'ended' then
   raise exception 'REPLACE: old assignment was not closed';end if;
 if (select count(*) from public.rlg_vehicle_assignments
   where placement_id=placement_id and status='active')<>1 then
   raise exception 'REPLACE: active assignment count incorrect';end if;
 if (select driver_id from public.rlg_vehicle_assignments
   where id=replacement_assignment)<>second_driver then
   raise exception 'REPLACE: new driver incorrect';end if;
 begin
   insert into public.rlg_placement_events(
     placement_id,assignment_id,driver_id,campaign_code,event_type,
     idempotency_key,is_qa,test_run_id
   ) values(placement_id,original_assignment,first_driver,'miami_qa','raw_scan',
     'placement:raw_scan:'||repeat('f',64),true,run_id);
   raise exception 'QA_ASSERT: stale driver produced accepted event';
 exception when others then
   if sqlerrm like 'QA_ASSERT:%' then raise;end if;
 end;
 begin
   update public.rlg_vehicle_assignments set driver_id=third_driver where id=original_assignment;
   raise exception 'QA_ASSERT: historical assignment mutated';
 exception when others then
   if sqlerrm like 'QA_ASSERT:%' then raise;end if;
 end;
 raise notice 'PASS: reassignment, historical preservation, stale proof rejection';

 -- A revoked QR can never produce another authoritative event.
 perform public.rlg_admin_qa_placement(gen_random_uuid(),'revoke',placement_id,null,
   null,null,null,'qa-operator','QA-TICKET-5');
 if (select status from public.rlg_vehicle_placements where id=placement_id)<>'revoked' then
   raise exception 'REVOKE: placement still active';end if;
 begin
   insert into public.rlg_placement_events(
     placement_id,assignment_id,driver_id,campaign_code,event_type,
     idempotency_key,is_qa,test_run_id
   ) values(placement_id,replacement_assignment,second_driver,'miami_qa','raw_scan',
     'placement:raw_scan:'||repeat('9',64),true,run_id);
   raise exception 'QA_ASSERT: revoked placement recorded a scan';
 exception when others then
   if sqlerrm like 'QA_ASSERT:%' then raise;end if;
 end;
 if (select count(*) from public.rlg_placement_events e where e.assignment_id=original_assignment)<>1
 or exists(select 1 from public.rlg_vehicle_assignments a
   where a.placement_id=placement_id and a.status='active') then
   raise exception 'REVOKE: event history lost or active assignment remains';end if;
 raise notice 'PASS: revocation and immutable historical evidence';

 -- Authorization checks; service role alone can issue/revoke.
 if has_table_privilege('anon','public.rlg_vehicle_placements','SELECT') or
    has_table_privilege('authenticated','public.rlg_placement_events','INSERT') or
    has_function_privilege('anon',
      'public.rlg_admin_qa_placement(uuid,text,uuid,uuid,text,text,text,text,text)','EXECUTE') then
   raise exception 'AUTH: public roles have access to placement authority';end if;
 raise notice 'PASS: public grants are denied';
end $qa$;
rollback;
-- Rollback is deliberate: the reusable local test DB remains clean.
