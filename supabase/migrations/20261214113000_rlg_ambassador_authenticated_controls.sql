-- Driver claim ownership and server-verified enrollment, restricted to service role.
begin;
alter table public.rlg_ambassador_enrollments
 add column auth_user_id uuid unique references auth.users(id) on delete restrict;
create index if not exists rlg_ambassador_enrollments_auth_user_idx
 on public.rlg_ambassador_enrollments(auth_user_id);
create or replace function public.rlg_enroll_authenticated_driver(
 p_user_id uuid, p_verified_email text, p_agreement_version text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_driver public.drivers%rowtype; v_id uuid; v_count integer;
begin
 if p_user_id is null or nullif(trim(coalesce(p_verified_email,'')),'') is null
    or nullif(trim(coalesce(p_agreement_version,'')),'') is null then
  raise exception 'Verified identity and agreement are required';
 end if;
 -- Checked by server against Supabase Auth /user; also verify against auth.users.
 if not exists(select 1 from auth.users u
   where u.id=p_user_id and lower(u.email)=lower(trim(p_verified_email))
   and u.email_confirmed_at is not null) then
  raise exception 'Confirmed identity required';
 end if;
 select count(*) into v_count from public.drivers
 where lower(trim(email))=lower(trim(p_verified_email)) and status='active';
 if v_count <> 1 then raise exception 'An individually verified active driver is required'; end if;
 select * into v_driver from public.drivers
 where lower(trim(email))=lower(trim(p_verified_email)) and status='active' limit 1;
 insert into public.rlg_ambassador_enrollments
  (driver_id,auth_user_id,status,agreement_version,agreement_accepted_at)
 values(v_driver.id,p_user_id,'pending',trim(p_agreement_version),now())
 on conflict(driver_id) do update
 set auth_user_id=excluded.auth_user_id,
     agreement_version=excluded.agreement_version,
     agreement_accepted_at=excluded.agreement_accepted_at,
     updated_at=now()
 where rlg_ambassador_enrollments.auth_user_id=p_user_id
   and rlg_ambassador_enrollments.status='pending'
 returning id into v_id;
 if v_id is null then raise exception 'Driver enrollment already exists or is locked'; end if;
 return v_id;
end $$;
revoke all on function public.rlg_enroll_authenticated_driver(uuid,text,text) from public,anon,authenticated;
grant execute on function public.rlg_enroll_authenticated_driver(uuid,text,text) to service_role;

-- Never change an existing financial ledger amount through a manual reward claim.
-- Only an independently settled transaction's existing ledger can be approved here.
create or replace function public.rlg_admin_review_ambassador_claim(
 p_claim_id uuid, p_action text
) returns text language plpgsql security definer set search_path = public as $$
declare v_claim public.rlg_ambassador_reward_claims%rowtype;
 v_rule public.rlg_ambassador_campaign_rules%rowtype;
 v_enrollment public.rlg_ambassador_enrollments%rowtype;
 v_ledger public.rlg_driver_reward_ledger%rowtype;
 v_transaction public.rlg_transactions%rowtype;
begin
 if p_action not in ('approve','reject','dispute') then raise exception 'Invalid action'; end if;
 select * into v_claim from public.rlg_ambassador_reward_claims where id=p_claim_id for update;
 if not found then raise exception 'Claim not found'; end if;
 select * into v_rule from public.rlg_ambassador_campaign_rules where id=v_claim.campaign_rule_id;
 select * into v_enrollment from public.rlg_ambassador_enrollments where id=v_claim.enrollment_id;
 if p_action = 'approve' then
  if v_claim.status <> 'pending' or v_enrollment.status <> 'approved'
    or v_rule.is_approved is distinct from true or v_claim.transaction_id is null
    or v_claim.reward_ledger_id is null then raise exception 'Claim not eligible for approval'; end if;
  select * into v_transaction from public.rlg_transactions where id=v_claim.transaction_id;
  select * into v_ledger from public.rlg_driver_reward_ledger where id=v_claim.reward_ledger_id;
  if v_transaction.status <> 'paid' or v_ledger.transaction_id <> v_transaction.id
     or v_ledger.driver_id <> v_enrollment.driver_id or v_ledger.entry_type <> 'reward_earned'
     or v_ledger.amount_cents <= 0 or v_rule.eligibility_event <> 'paid_transaction'
     or v_transaction.refunded_amount_cents > 0 then
   raise exception 'Verified paid transaction reward required';
  end if;
  update public.rlg_ambassador_reward_claims set status='approved', reviewed_at=now()
  where id=p_claim_id;
 elsif p_action='reject' then
  if v_claim.status <> 'pending' then raise exception 'Only pending claims may be rejected'; end if;
  update public.rlg_ambassador_reward_claims set status='rejected', reviewed_at=now()
  where id=p_claim_id;
 else
  if v_claim.status not in ('pending','approved','paid') then raise exception 'Claim not disputable'; end if;
  update public.rlg_ambassador_reward_claims set status='disputed', reviewed_at=now()
  where id=p_claim_id;
 end if;
 return p_action;
end $$;
revoke all on function public.rlg_admin_review_ambassador_claim(uuid,text) from public,anon,authenticated;
grant execute on function public.rlg_admin_review_ambassador_claim(uuid,text) to service_role;

create or replace function public.rlg_admin_review_ambassador_enrollment(
 p_enrollment_id uuid,p_action text
) returns text language plpgsql security definer set search_path = public as $$
declare v_enrollment public.rlg_ambassador_enrollments%rowtype;
begin
 if p_action not in ('approve','reject','suspend') then raise exception 'Invalid action'; end if;
 select * into v_enrollment from public.rlg_ambassador_enrollments where id=p_enrollment_id for update;
 if not found then raise exception 'Enrollment not found'; end if;
 if p_action='approve' and (v_enrollment.status <> 'pending' or v_enrollment.auth_user_id is null
    or v_enrollment.agreement_accepted_at is null) then raise exception 'Enrollment not approvable'; end if;
 if p_action='reject' and v_enrollment.status <> 'pending' then raise exception 'Enrollment not rejectable'; end if;
 if p_action='suspend' and v_enrollment.status <> 'approved' then raise exception 'Enrollment not suspendable'; end if;
 update public.rlg_ambassador_enrollments
 set status=case p_action when 'approve' then 'approved' when 'reject' then 'rejected' else 'suspended' end,
     approved_at=case when p_action='approve' then now() else approved_at end,
     reviewed_at=now(),updated_at=now()
 where id=p_enrollment_id;
 return p_action;
end $$;
revoke all on function public.rlg_admin_review_ambassador_enrollment(uuid,text) from public,anon,authenticated;
grant execute on function public.rlg_admin_review_ambassador_enrollment(uuid,text) to service_role;
commit;
