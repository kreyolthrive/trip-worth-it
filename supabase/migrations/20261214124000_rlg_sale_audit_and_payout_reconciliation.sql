-- Auditable, service-role-only sale economics and payable-claim reconciliation.
-- This migration DOES NOT invoke Stripe and DOES NOT transfer or pay money.
begin;

create or replace view public.rlg_sale_audit_view
with (security_invoker = true)
as
select
 t.id as transaction_id,
 t.referral_id, t.business_id, t.driver_id,
 t.status as payment_status,
 t.currency,
 t.gross_amount_cents,
 t.rlg_commission_cents as original_platform_commission_cents,
 t.merchant_pre_processing_cents as original_business_pre_processing_cents,
 t.driver_reward_cents as configured_driver_reward_cents,
 t.refunded_amount_cents,
 coalesce((select sum(l.amount_cents) from public.rlg_commission_ledger l
           where l.transaction_id=t.id),0)::bigint as net_booked_platform_commission_cents,
 coalesce((select sum(r.amount_cents) from public.rlg_driver_reward_ledger r
           where r.transaction_id=t.id),0)::bigint as net_booked_driver_rewards_cents,
 coalesce((select sum(r.amount_cents) from public.rlg_driver_reward_ledger r
           where r.transaction_id=t.id and r.status='paid'),0)::bigint as paid_driver_rewards_cents,
 coalesce((select sum(r.amount_cents) from public.rlg_driver_reward_ledger r
           where r.transaction_id=t.id and r.status in ('pending','payable','scheduled')),0)::bigint as unsettled_driver_rewards_cents,
 t.stripe_checkout_session_id,
 t.stripe_payment_intent_id,
 t.stripe_charge_id,
 t.stripe_connected_account_id,
 t.created_at, t.paid_at
from public.rlg_transactions t
where t.pricing_model_snapshot='transaction_percentage'
  and exists(select 1 from public.rlg_sale_checkout_reservations s where s.transaction_id=t.id);

revoke all on public.rlg_sale_audit_view from public,anon,authenticated;
grant select on public.rlg_sale_audit_view to service_role;

create or replace function public.rlg_reconcile_paid_ambassador_claims(
 p_limit integer default 100
) returns integer language plpgsql security definer set search_path=public as $$
declare v_count integer:=0;
begin
 if p_limit is null or p_limit<1 or p_limit>500 then raise exception 'Invalid limit';end if;
 -- Status may only become "paid" after existing reward ledger and payout item both
 -- confirm paid. This function never initiates a Stripe transfer or payout.
 with payable as (
  select c.id
  from public.rlg_ambassador_reward_claims c
  join public.rlg_driver_reward_ledger r on r.id=c.reward_ledger_id
  join public.rlg_payout_items i on i.id=r.payout_item_id
  where c.status='approved'
    and r.entry_type='reward_earned'
    and r.status='paid'
    and r.paid_at is not null
    and i.status='paid'
    and i.paid_at is not null
    and i.stripe_transfer_id is not null
    and i.net_payout_cents>=0
  order by c.created_at, c.id
  for update of c skip locked
  limit p_limit
 )
 update public.rlg_ambassador_reward_claims c
 set status='paid',reviewed_at=now()
 from payable p where p.id=c.id;
 get diagnostics v_count=row_count;
 return v_count;
end $$;

revoke all on function public.rlg_reconcile_paid_ambassador_claims(integer)
  from public,anon,authenticated;
grant execute on function public.rlg_reconcile_paid_ambassador_claims(integer)
  to service_role;
commit;
