-- QA-only placement administration. Do not apply except to isolated RLG preview.
begin;
create table if not exists public.rlg_placement_admin_audit (
  request_key uuid primary key,
  placement_id uuid not null references public.rlg_vehicle_placements(id) on delete restrict,
  assignment_id uuid references public.rlg_vehicle_assignments(id) on delete restrict,
  action text not null check (action in ('issue','revoke','replace')),
  actor text not null,
  approval_reference text not null,
  occurred_at timestamptz not null default now()
);
alter table public.rlg_placement_admin_audit enable row level security;
revoke all on public.rlg_placement_admin_audit from public, anon, authenticated;
grant select,insert on public.rlg_placement_admin_audit to service_role;

-- Reject edits to past assignment identity/approval records. A current assignment
-- may only be closed once. Revocation and replacement are immutable history.
create or replace function public.rlg_guard_vehicle_assignment_history()
returns trigger language plpgsql set search_path=public,pg_temp as $rlg$
begin
  if old.status <> 'active' then raise exception 'Historical assignment is immutable'; end if;
  if (to_jsonb(new) - 'status' - 'valid_until' - 'ended_at') <>
     (to_jsonb(old) - 'status' - 'valid_until' - 'ended_at') then
    raise exception 'Assignment identity and approval are immutable';
  end if;
  if new.status not in ('ended','revoked','suspended') or new.ended_at is null
      or new.valid_until is distinct from new.ended_at
      or new.ended_at < old.valid_from then
    raise exception 'Assignment must close once at a valid time';
  end if;
  return new;
end $rlg$;
drop trigger if exists rlg_vehicle_assignment_history_guard on public.rlg_vehicle_assignments;
create trigger rlg_vehicle_assignment_history_guard
before update on public.rlg_vehicle_assignments
for each row execute function public.rlg_guard_vehicle_assignment_history();

-- Independent server validation on each event; a signed cookie alone does not
-- authorize another driver, campaign, or ended assignment. This pilot is QA only.
create or replace function public.rlg_guard_placement_event_authority()
returns trigger language plpgsql set search_path=public,pg_temp as $rlg$
begin
  if new.is_qa is distinct from true or new.test_run_id is null or
    not exists (
      select 1 from public.rlg_vehicle_placements p
      join public.rlg_vehicle_assignments a on a.placement_id=p.id
      join public.drivers d on d.id=a.driver_id
      where p.id=new.placement_id and a.id=new.assignment_id
       and d.id=new.driver_id and p.campaign_code=new.campaign_code
       and p.status='active' and a.status='active' and d.status='active'
       and a.valid_from<=statement_timestamp()
       and (a.valid_until is null or a.valid_until>statement_timestamp())
    ) then raise exception 'Placement event authority not valid'; end if;
  if new.event_type='business_action_click' and
    (new.business_slug is null or not exists (
      select 1 from public.rlg_businesses b
      where b.slug=new.business_slug and b.is_active=true
    )) then raise exception 'Business action must reference an active listing'; end if;
  return new;
end $rlg$;
drop trigger if exists rlg_placement_event_authority_guard on public.rlg_placement_events;
create trigger rlg_placement_event_authority_guard before insert
on public.rlg_placement_events for each row
execute function public.rlg_guard_placement_event_authority();

create or replace function public.rlg_placement_event_immutable()
returns trigger language plpgsql set search_path=public,pg_temp as $rlg$
begin
  raise exception 'Placement event evidence is append-only';
end $rlg$;
drop trigger if exists rlg_placement_event_immutable_guard on public.rlg_placement_events;
create trigger rlg_placement_event_immutable_guard before update or delete
on public.rlg_placement_events for each row execute function public.rlg_placement_event_immutable();

-- One atomic operator command: issue, revoke, or reassign. Never issue live
-- placement tokens through this RPC; only the server generates the QR secret.
create or replace function public.rlg_admin_qa_placement(
 p_request_key uuid, p_action text, p_placement_id uuid, p_driver_id uuid,
 p_token_hash text, p_campaign_code text, p_vehicle_reference text,
 p_actor text, p_approval_reference text
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $rlg$
declare v_p uuid; v_a uuid; v_time timestamptz:=statement_timestamp();
begin
 if p_request_key is null or p_action is null or p_action not in ('issue','revoke','replace') or
    length(trim(coalesce(p_actor,''))) not between 3 and 100 or
    length(trim(coalesce(p_approval_reference,''))) not between 3 and 160 then
   raise exception 'Invalid operator authorization record';
 end if;
 if exists(select 1 from public.rlg_placement_admin_audit where request_key=p_request_key) then
   raise exception 'Operator request replay';
 end if;
 if p_action='issue' then
   if p_token_hash is null or p_token_hash !~ '^[a-f0-9]{64}
      p_campaign_code is null or p_campaign_code !~ '^[a-z0-9][a-z0-9_-]{0,79}
      length(trim(coalesce(p_vehicle_reference,''))) not between 3 and 100 then
      raise exception 'Invalid issuance parameters'; end if;
   if not exists(select 1 from public.drivers d
     where d.id=p_driver_id and d.status='active') then
      raise exception 'Driver not active'; end if;
   insert into public.rlg_vehicle_placements
     (placement_code, token_hash, campaign_code, status, metadata)
   values ('qa-' || gen_random_uuid()::text,p_token_hash,p_campaign_code,
           'active',jsonb_build_object('qa_only',true))
   returning id into v_p;
   insert into public.rlg_vehicle_assignments
     (placement_id,driver_id,vehicle_reference,status,approved_by,approval_reference)
   values (v_p,p_driver_id,trim(p_vehicle_reference),'active',trim(p_actor),
           trim(p_approval_reference))
   returning id into v_a;
 else
   if p_placement_id is null then raise exception 'Placement required';end if;
   select id into v_p from public.rlg_vehicle_placements
    where id=p_placement_id and status='active'
      and metadata->>'qa_only'='true' for update;
   if v_p is null then raise exception 'Active QA placement not found'; end if;
   select id into v_a from public.rlg_vehicle_assignments
    where placement_id=v_p and status='active' for update;
   if v_a is null then raise exception 'Active assignment not found';end if;
   update public.rlg_vehicle_assignments
    set status=case when p_action='revoke' then 'revoked' else 'ended' end,
        valid_until=v_time,ended_at=v_time where id=v_a;
   if p_action='revoke' then
      update public.rlg_vehicle_placements
      set status='revoked',revoked_at=v_time,updated_at=v_time where id=v_p;
   else
      if p_driver_id is null or
         length(trim(coalesce(p_vehicle_reference,''))) not between 3 and 100 or
         not exists(select 1 from public.drivers d where d.id=p_driver_id
                    and d.status='active') then
        raise exception 'Replacement driver not approved';end if;
      insert into public.rlg_vehicle_assignments
        (placement_id,driver_id,vehicle_reference,approved_by,approval_reference,valid_from,status)
      values (v_p,p_driver_id,trim(p_vehicle_reference),
              trim(p_actor),trim(p_approval_reference),v_time,'active')
      returning id into v_a;
   end if;
 end if;
 insert into public.rlg_placement_admin_audit
 (request_key,placement_id,assignment_id,action,actor,approval_reference)
 values(p_request_key,v_p,v_a,p_action,trim(p_actor),trim(p_approval_reference));
 return jsonb_build_object('placementId',v_p,'assignmentId',v_a,'status',p_action);
end $rlg$;
revoke all on function public.rlg_admin_qa_placement(uuid,text,uuid,uuid,text,text,text,text,text)
 from public,anon,authenticated;
grant execute on function public.rlg_admin_qa_placement(uuid,text,uuid,uuid,text,text,text,text,text)
 to service_role;
revoke all on function public.rlg_guard_vehicle_assignment_history() from public,anon,authenticated;
revoke all on function public.rlg_guard_placement_event_authority() from public,anon,authenticated;
revoke all on function public.rlg_placement_event_immutable() from public,anon,authenticated;
commit;
 or p_driver_id is null or
      p_campaign_code !~ '^[a-z0-9][a-z0-9_-]{0,79}$' or
      length(trim(coalesce(p_vehicle_reference,''))) not between 3 and 100 then
      raise exception 'Invalid issuance parameters'; end if;
   if not exists(select 1 from public.drivers d
     where d.id=p_driver_id and d.status='active') then
      raise exception 'Driver not active'; end if;
   insert into public.rlg_vehicle_placements
     (placement_code, token_hash, campaign_code, status, metadata)
   values ('qa-' || gen_random_uuid()::text,p_token_hash,p_campaign_code,
           'active',jsonb_build_object('qa_only',true))
   returning id into v_p;
   insert into public.rlg_vehicle_assignments
     (placement_id,driver_id,vehicle_reference,status,approved_by,approval_reference)
   values (v_p,p_driver_id,trim(p_vehicle_reference),'active',trim(p_actor),
           trim(p_approval_reference))
   returning id into v_a;
 else
   if p_placement_id is null then raise exception 'Placement required';end if;
   select id into v_p from public.rlg_vehicle_placements
    where id=p_placement_id and status='active'
      and metadata->>'qa_only'='true' for update;
   if v_p is null then raise exception 'Active QA placement not found'; end if;
   select id into v_a from public.rlg_vehicle_assignments
    where placement_id=v_p and status='active' for update;
   if v_a is null then raise exception 'Active assignment not found';end if;
   update public.rlg_vehicle_assignments
    set status=case when p_action='revoke' then 'revoked' else 'ended' end,
        valid_until=v_time,ended_at=v_time where id=v_a;
   if p_action='revoke' then
      update public.rlg_vehicle_placements
      set status='revoked',revoked_at=v_time,updated_at=v_time where id=v_p;
   else
      if p_driver_id is null or
         length(trim(coalesce(p_vehicle_reference,''))) not between 3 and 100 or
         not exists(select 1 from public.drivers d where d.id=p_driver_id
                    and d.status='active') then
        raise exception 'Replacement driver not approved';end if;
      insert into public.rlg_vehicle_assignments
        (placement_id,driver_id,vehicle_reference,approved_by,approval_reference,valid_from,status)
      values (v_p,p_driver_id,trim(p_vehicle_reference),
              trim(p_actor),trim(p_approval_reference),v_time,'active')
      returning id into v_a;
   end if;
 end if;
 insert into public.rlg_placement_admin_audit
 (request_key,placement_id,assignment_id,action,actor,approval_reference)
 values(p_request_key,v_p,v_a,p_action,trim(p_actor),trim(p_approval_reference));
 return jsonb_build_object('placementId',v_p,'assignmentId',v_a,'status',p_action);
end $rlg$;
revoke all on function public.rlg_admin_qa_placement(uuid,text,uuid,uuid,text,text,text,text,text)
 from public,anon,authenticated;
grant execute on function public.rlg_admin_qa_placement(uuid,text,uuid,uuid,text,text,text,text,text)
 to service_role;
revoke all on function public.rlg_guard_vehicle_assignment_history() from public,anon,authenticated;
revoke all on function public.rlg_guard_placement_event_authority() from public,anon,authenticated;
revoke all on function public.rlg_placement_event_immutable() from public,anon,authenticated;
commit;
 or
      length(trim(coalesce(p_vehicle_reference,''))) not between 3 and 100 then
      raise exception 'Invalid issuance parameters'; end if;
   if not exists(select 1 from public.drivers d
     where d.id=p_driver_id and d.status='active') then
      raise exception 'Driver not active'; end if;
   insert into public.rlg_vehicle_placements
     (placement_code, token_hash, campaign_code, status, metadata)
   values ('qa-' || gen_random_uuid()::text,p_token_hash,p_campaign_code,
           'active',jsonb_build_object('qa_only',true))
   returning id into v_p;
   insert into public.rlg_vehicle_assignments
     (placement_id,driver_id,vehicle_reference,status,approved_by,approval_reference)
   values (v_p,p_driver_id,trim(p_vehicle_reference),'active',trim(p_actor),
           trim(p_approval_reference))
   returning id into v_a;
 else
   if p_placement_id is null then raise exception 'Placement required';end if;
   select id into v_p from public.rlg_vehicle_placements
    where id=p_placement_id and status='active'
      and metadata->>'qa_only'='true' for update;
   if v_p is null then raise exception 'Active QA placement not found'; end if;
   select id into v_a from public.rlg_vehicle_assignments
    where placement_id=v_p and status='active' for update;
   if v_a is null then raise exception 'Active assignment not found';end if;
   update public.rlg_vehicle_assignments
    set status=case when p_action='revoke' then 'revoked' else 'ended' end,
        valid_until=v_time,ended_at=v_time where id=v_a;
   if p_action='revoke' then
      update public.rlg_vehicle_placements
      set status='revoked',revoked_at=v_time,updated_at=v_time where id=v_p;
   else
      if p_driver_id is null or
         length(trim(coalesce(p_vehicle_reference,''))) not between 3 and 100 or
         not exists(select 1 from public.drivers d where d.id=p_driver_id
                    and d.status='active') then
        raise exception 'Replacement driver not approved';end if;
      insert into public.rlg_vehicle_assignments
        (placement_id,driver_id,vehicle_reference,approved_by,approval_reference,valid_from,status)
      values (v_p,p_driver_id,trim(p_vehicle_reference),
              trim(p_actor),trim(p_approval_reference),v_time,'active')
      returning id into v_a;
   end if;
 end if;
 insert into public.rlg_placement_admin_audit
 (request_key,placement_id,assignment_id,action,actor,approval_reference)
 values(p_request_key,v_p,v_a,p_action,trim(p_actor),trim(p_approval_reference));
 return jsonb_build_object('placementId',v_p,'assignmentId',v_a,'status',p_action);
end $rlg$;
revoke all on function public.rlg_admin_qa_placement(uuid,text,uuid,uuid,text,text,text,text,text)
 from public,anon,authenticated;
grant execute on function public.rlg_admin_qa_placement(uuid,text,uuid,uuid,text,text,text,text,text)
 to service_role;
revoke all on function public.rlg_guard_vehicle_assignment_history() from public,anon,authenticated;
revoke all on function public.rlg_guard_placement_event_authority() from public,anon,authenticated;
revoke all on function public.rlg_placement_event_immutable() from public,anon,authenticated;
commit;
 or p_driver_id is null or
      p_campaign_code !~ '^[a-z0-9][a-z0-9_-]{0,79}$' or
      length(trim(coalesce(p_vehicle_reference,''))) not between 3 and 100 then
      raise exception 'Invalid issuance parameters'; end if;
   if not exists(select 1 from public.drivers d
     where d.id=p_driver_id and d.status='active') then
      raise exception 'Driver not active'; end if;
   insert into public.rlg_vehicle_placements
     (placement_code, token_hash, campaign_code, status, metadata)
   values ('qa-' || gen_random_uuid()::text,p_token_hash,p_campaign_code,
           'active',jsonb_build_object('qa_only',true))
   returning id into v_p;
   insert into public.rlg_vehicle_assignments
     (placement_id,driver_id,vehicle_reference,status,approved_by,approval_reference)
   values (v_p,p_driver_id,trim(p_vehicle_reference),'active',trim(p_actor),
           trim(p_approval_reference))
   returning id into v_a;
 else
   if p_placement_id is null then raise exception 'Placement required';end if;
   select id into v_p from public.rlg_vehicle_placements
    where id=p_placement_id and status='active'
      and metadata->>'qa_only'='true' for update;
   if v_p is null then raise exception 'Active QA placement not found'; end if;
   select id into v_a from public.rlg_vehicle_assignments
    where placement_id=v_p and status='active' for update;
   if v_a is null then raise exception 'Active assignment not found';end if;
   update public.rlg_vehicle_assignments
    set status=case when p_action='revoke' then 'revoked' else 'ended' end,
        valid_until=v_time,ended_at=v_time where id=v_a;
   if p_action='revoke' then
      update public.rlg_vehicle_placements
      set status='revoked',revoked_at=v_time,updated_at=v_time where id=v_p;
   else
      if p_driver_id is null or
         length(trim(coalesce(p_vehicle_reference,''))) not between 3 and 100 or
         not exists(select 1 from public.drivers d where d.id=p_driver_id
                    and d.status='active') then
        raise exception 'Replacement driver not approved';end if;
      insert into public.rlg_vehicle_assignments
        (placement_id,driver_id,vehicle_reference,approved_by,approval_reference,valid_from,status)
      values (v_p,p_driver_id,trim(p_vehicle_reference),
              trim(p_actor),trim(p_approval_reference),v_time,'active')
      returning id into v_a;
   end if;
 end if;
 insert into public.rlg_placement_admin_audit
 (request_key,placement_id,assignment_id,action,actor,approval_reference)
 values(p_request_key,v_p,v_a,p_action,trim(p_actor),trim(p_approval_reference));
 return jsonb_build_object('placementId',v_p,'assignmentId',v_a,'status',p_action);
end $rlg$;
revoke all on function public.rlg_admin_qa_placement(uuid,text,uuid,uuid,text,text,text,text,text)
 from public,anon,authenticated;
grant execute on function public.rlg_admin_qa_placement(uuid,text,uuid,uuid,text,text,text,text,text)
 to service_role;
revoke all on function public.rlg_guard_vehicle_assignment_history() from public,anon,authenticated;
revoke all on function public.rlg_guard_placement_event_authority() from public,anon,authenticated;
revoke all on function public.rlg_placement_event_immutable() from public,anon,authenticated;
commit;
