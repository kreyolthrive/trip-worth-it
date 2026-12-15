-- Prevent generic legacy payout scheduler from releasing unapproved Ambassador sale rewards.
-- Existing qualified-lead rewards keep their established behavior; sale rewards require claim approval.
begin;
create or replace function public.rlg_guard_ambassador_sale_reward_payable()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if new.status is distinct from old.status and old.idempotency_key like 'sale:reward:%'
    and new.status in ('payable','scheduled','paid') then
  if not exists (
   select 1 from public.rlg_ambassador_reward_claims c
   join public.rlg_ambassador_enrollments e on e.id=c.enrollment_id
   join public.rlg_ambassador_campaign_rules rule on rule.id=c.campaign_rule_id
   join public.rlg_driver_accounts a on a.driver_id=old.driver_id
   join public.rlg_transactions tx on tx.id=old.transaction_id
   where c.reward_ledger_id=old.id
     and c.status='approved' and e.status='approved' and rule.is_approved=true
     and e.driver_id=old.driver_id
     and tx.status='paid' and tx.refunded_amount_cents=0
     and a.ambassador_reward_approved=true and a.is_active=true
     and a.payouts_enabled=true and a.onboarding_status='complete'
     and a.stripe_account_id is not null
     and old.eligible_at <= now()
  ) then
   raise exception 'Ambassador sale reward is not payable or approved';
  end if;
 end if;
 return new;
end $$;
drop trigger if exists rlg_ambassador_sale_reward_payable_guard on public.rlg_driver_reward_ledger;
create trigger rlg_ambassador_sale_reward_payable_guard
before update on public.rlg_driver_reward_ledger
for each row execute function public.rlg_guard_ambassador_sale_reward_payable();
revoke all on function public.rlg_guard_ambassador_sale_reward_payable() from public,anon,authenticated;
grant execute on function public.rlg_guard_ambassador_sale_reward_payable() to service_role;
commit;
