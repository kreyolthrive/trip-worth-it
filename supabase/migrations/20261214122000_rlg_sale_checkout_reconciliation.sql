-- Sandbox-only sale accounting. Qualified-lead settlement SQL remains unchanged.
-- Webhook HTTP handler MUST validate the Stripe signature before invoking these service-role-only RPCs.
begin;
create table if not exists public.rlg_sale_webhook_events (
 stripe_event_id text primary key,
 event_type text not null,
 object_id text not null,
 payload_sha256 text not null,
 transaction_id uuid references public.rlg_transactions(id),
 processing_status text not null default 'received' check(processing_status in ('received','processed','ignored')),
 decision text not null default 'received',
 created_at timestamptz not null default now()
);
alter table public.rlg_sale_webhook_events enable row level security;
revoke all on public.rlg_sale_webhook_events from public,anon,authenticated;
grant all on public.rlg_sale_webhook_events to service_role;
create or replace function public.rlg_record_sale_checkout_session(
 p_transaction_id uuid,p_checkout_session_id text,p_connected_account_id text
) returns text language plpgsql security definer set search_path=public as $$
declare v_sale public.rlg_sale_checkout_reservations%rowtype;v_tx public.rlg_transactions%rowtype;
begin
 if p_checkout_session_id not like 'cs_test_%' or p_connected_account_id not like 'acct_%' then raise exception 'Test checkout and connected account required'; end if;
 select * into v_sale from public.rlg_sale_checkout_reservations where transaction_id=p_transaction_id for update;
 if not found then raise exception 'Checkout reservation not found';end if;
 select * into v_tx from public.rlg_transactions where id=p_transaction_id for update;
 if v_tx.provider<>'stripe' or v_tx.status not in ('initiated','pending') or v_tx.pricing_model_snapshot<>'transaction_percentage' then raise exception 'Checkout state not eligible';end if;
 if (select m.stripe_account_id from public.rlg_merchant_accounts m where m.business_id=v_tx.business_id) is distinct from p_connected_account_id then raise exception 'Connected account does not match merchant';end if;
 if v_sale.stripe_checkout_session_id is not null and v_sale.stripe_checkout_session_id<>p_checkout_session_id
 then raise exception 'Immutable checkout session mismatch';end if;
 update public.rlg_sale_checkout_reservations
 set stripe_checkout_session_id=coalesce(stripe_checkout_session_id,p_checkout_session_id),
 status='checkout_created',updated_at=now() where id=v_sale.id;
 update public.rlg_transactions set stripe_checkout_session_id=coalesce(stripe_checkout_session_id,p_checkout_session_id),
 stripe_connected_account_id=coalesce(stripe_connected_account_id,p_connected_account_id),
 status=case when status='initiated' then 'pending' else status end where id=p_transaction_id;
 return 'recorded';
end $$;
revoke all on function public.rlg_record_sale_checkout_session(uuid,text,text) from public,anon,authenticated;
grant execute on function public.rlg_record_sale_checkout_session(uuid,text,text) to service_role;

-- All input here is sourced from a verified, raw Stripe event and checked against an immutable checkout reservation.
create or replace function public.rlg_apply_sale_stripe_webhook(
 p_event_id text,p_event_type text,p_object_id text,p_payload_sha256 text,
 p_transaction_id uuid,p_payment_intent_id text,p_charge_id text,
 p_gross_cents bigint,p_currency text,p_destination text,p_application_fee_cents bigint,
 p_cumulative_refunded_cents bigint default 0
) returns text language plpgsql security definer set search_path=public as $$
declare
 v_sale public.rlg_sale_checkout_reservations%rowtype;
 v_tx public.rlg_transactions%rowtype;
 v_event public.rlg_sale_webhook_events%rowtype;
 v_reversed_commission bigint;v_reversed_rewards bigint;
 v_commission_target bigint;v_reward_target bigint;
 v_commission_delta bigint;v_reward_delta bigint;
 v_driver_account public.rlg_driver_accounts%rowtype;
 v_enrollment public.rlg_ambassador_enrollments%rowtype;
 v_rule public.rlg_ambassador_campaign_rules%rowtype;
 v_reward_id uuid;
begin
 if p_event_id !~ '^evt_[A-Za-z0-9]+$' or p_payload_sha256 !~ '^[a-f0-9]{64}$'
 or p_object_id is null or p_object_id='' then raise exception 'Malformed verified Stripe event';end if;
 if p_event_type not in ('payment_intent.succeeded','payment_intent.payment_failed',
 'charge.refunded','charge.dispute.created') then raise exception 'Unsupported sale event';end if;
 if p_currency <> 'usd' or p_gross_cents<=0 or p_gross_cents is null
 or p_application_fee_cents<0 or p_application_fee_cents is null
 or p_cumulative_refunded_cents<0 or p_cumulative_refunded_cents>p_gross_cents
 then raise exception 'Invalid settlement amounts';end if;
 select * into v_sale from public.rlg_sale_checkout_reservations
 where transaction_id=p_transaction_id for update;
 if not found or v_sale.stripe_checkout_session_id is null then
  raise exception 'Unregistered checkout session';
 end if;
 select * into v_tx from public.rlg_transactions where id=p_transaction_id for update;
 if not found or v_tx.provider<>'stripe' or v_tx.pricing_model_snapshot<>'transaction_percentage'
 or v_tx.gross_amount_cents<>p_gross_cents or v_tx.currency<>p_currency
 or v_tx.rlg_commission_cents<>p_application_fee_cents
 or v_tx.stripe_connected_account_id is distinct from p_destination
 then raise exception 'Transaction financial identity mismatch';end if;
 if p_payment_intent_id !~ '^pi_[A-Za-z0-9]+$' then raise exception 'PaymentIntent required';end if;
 if v_tx.stripe_payment_intent_id is not null and v_tx.stripe_payment_intent_id<>p_payment_intent_id
 then raise exception 'PaymentIntent mismatch';end if;
 if p_charge_id is not null and v_tx.stripe_charge_id is not null and v_tx.stripe_charge_id<>p_charge_id
 then raise exception 'Charge identity mismatch';end if;
 insert into public.rlg_sale_webhook_events(stripe_event_id,event_type,object_id,payload_sha256,transaction_id)
 values(p_event_id,p_event_type,p_object_id,p_payload_sha256,p_transaction_id)
 on conflict(stripe_event_id) do nothing;
 select * into v_event from public.rlg_sale_webhook_events where stripe_event_id=p_event_id for update;
 if v_event.payload_sha256<>p_payload_sha256 or v_event.object_id<>p_object_id
 or v_event.event_type<>p_event_type or v_event.transaction_id<>p_transaction_id
 then raise exception 'Stripe event replay identity mismatch';end if;
 if v_event.processing_status<>'received' then return 'replayed';end if;
 if p_event_type='payment_intent.succeeded' then
  if v_tx.status not in ('initiated','pending','paid','partially_refunded','refunded','disputed')
  then raise exception 'Cannot settle cancelled or failed transaction';end if;
  update public.rlg_transactions set
   stripe_payment_intent_id=coalesce(stripe_payment_intent_id,p_payment_intent_id),
   stripe_charge_id=coalesce(stripe_charge_id,p_charge_id),
   status=case when status in ('refunded','partially_refunded','disputed') then status else 'paid' end,
   paid_at=coalesce(paid_at,now()) where id=p_transaction_id;
  update public.rlg_sale_checkout_reservations set status=case when status in ('refunded','partially_refunded','disputed') then status else 'paid' end,
   updated_at=now() where id=v_sale.id;
  if v_tx.rlg_commission_cents>0 then
   insert into public.rlg_commission_ledger(transaction_id,business_id,driver_id,idempotency_key,source_event_id,entry_type,amount_cents,currency)
   values(v_tx.id,v_tx.business_id,v_tx.driver_id,'sale:commission:'||v_tx.id,'sale:'||v_tx.id,'commission_earned',v_tx.rlg_commission_cents,'usd')
   on conflict(idempotency_key) do nothing;
  end if;
  -- Only approved, verified sale rewards can be earned. Never reward the scan or payment attempt.
  if v_tx.driver_id is not null and v_tx.driver_reward_cents>0 and v_tx.refunded_amount_cents=0 then
   select * into v_driver_account from public.rlg_driver_accounts where driver_id=v_tx.driver_id
     and ambassador_reward_approved=true and is_active=true;
   select * into v_enrollment from public.rlg_ambassador_enrollments where driver_id=v_tx.driver_id and status='approved';
   select * into v_rule from public.rlg_ambassador_campaign_rules
    where campaign_code=v_tx.metadata->>'reward_campaign' and is_approved=true
     and eligibility_event='paid_transaction' and active_from<=v_tx.created_at
     and (active_until is null or active_until>v_tx.created_at);
   if v_driver_account.id is not null and v_enrollment.id is not null and v_rule.id is not null
    and v_tx.driver_reward_cents<=v_tx.rlg_commission_cents then
     insert into public.rlg_driver_reward_ledger(transaction_id,referral_id,driver_id,business_id,idempotency_key,source_event_id,entry_type,amount_cents,currency,status,eligible_at,metadata)
     values(v_tx.id,v_tx.referral_id,v_tx.driver_id,v_tx.business_id,'sale:reward:'||v_tx.id,'sale:reward:'||v_tx.id,'reward_earned',v_tx.driver_reward_cents,'usd','pending',
      now()+make_interval(days=>v_driver_account.reward_hold_days),jsonb_build_object('campaign_rule_id',v_rule.id))
     on conflict(idempotency_key) do nothing returning id into v_reward_id;
     if v_reward_id is null then select id into v_reward_id from public.rlg_driver_reward_ledger where idempotency_key='sale:reward:'||v_tx.id;end if;
     insert into public.rlg_ambassador_reward_claims(enrollment_id,campaign_rule_id,source_event_key,transaction_id,reward_ledger_id,status)
     values(v_enrollment.id,v_rule.id,'sale:'||v_tx.id,v_tx.id,v_reward_id,'pending')
     on conflict(campaign_rule_id,source_event_key) do nothing;
   end if;
  end if;
 elsif p_event_type='payment_intent.payment_failed' then
  if v_tx.status in ('initiated','pending') then
   update public.rlg_transactions set status='failed',stripe_payment_intent_id=coalesce(stripe_payment_intent_id,p_payment_intent_id),
    failed_at=coalesce(failed_at,now()) where id=p_transaction_id;
   update public.rlg_sale_checkout_reservations set status='failed',updated_at=now() where id=v_sale.id;
  end if;
 elsif p_event_type='charge.refunded' then
  if v_tx.paid_at is null then raise exception 'Refund without verified paid transaction';end if;
  if p_cumulative_refunded_cents < v_tx.refunded_amount_cents then raise exception 'Stale refund amount';end if;
  v_commission_target=(v_tx.rlg_commission_cents*p_cumulative_refunded_cents+v_tx.gross_amount_cents/2)/v_tx.gross_amount_cents;
  v_reward_target=(v_tx.driver_reward_cents*p_cumulative_refunded_cents+v_tx.gross_amount_cents/2)/v_tx.gross_amount_cents;
  select coalesce(-sum(amount_cents),0) into v_reversed_commission from public.rlg_commission_ledger
   where transaction_id=v_tx.id and entry_type='commission_reversal';
  select coalesce(-sum(amount_cents),0) into v_reversed_rewards from public.rlg_driver_reward_ledger
   where transaction_id=v_tx.id and entry_type='reward_reversal';
  v_commission_delta=v_commission_target-v_reversed_commission;
  v_reward_delta=v_reward_target-v_reversed_rewards;
  if v_commission_delta<0 or v_reward_delta<0 then raise exception 'Refund amount not monotonic';end if;
  if v_commission_delta>0 then
   insert into public.rlg_commission_ledger(transaction_id,business_id,driver_id,idempotency_key,source_event_id,entry_type,amount_cents,currency)
   values(v_tx.id,v_tx.business_id,v_tx.driver_id,'sale:commission_refund:'||p_event_id,'refund:commission:'||p_event_id,'commission_reversal',-v_commission_delta,'usd');
  end if;
  -- Reverse only a reward that was actually earned, not an unearned configured amount.
  if exists(select 1 from public.rlg_driver_reward_ledger where idempotency_key='sale:reward:'||v_tx.id)
     and v_reward_delta>0 then
   insert into public.rlg_driver_reward_ledger(transaction_id,referral_id,driver_id,business_id,idempotency_key,source_event_id,entry_type,amount_cents,currency,status)
   values(v_tx.id,v_tx.referral_id,v_tx.driver_id,v_tx.business_id,'sale:reward_refund:'||p_event_id,'refund:reward:'||p_event_id,
    'reward_reversal',-v_reward_delta,'usd','pending');
  end if;
  update public.rlg_transactions set refunded_amount_cents=p_cumulative_refunded_cents,
   refunded_at=coalesce(refunded_at,now()),
   status=case when p_cumulative_refunded_cents=p_gross_cents then 'refunded' else 'partially_refunded' end
   where id=v_tx.id;
  update public.rlg_sale_checkout_reservations set refunded_amount_cents=p_cumulative_refunded_cents,
   status=case when p_cumulative_refunded_cents=p_gross_cents then 'refunded' else 'partially_refunded' end,updated_at=now()
   where id=v_sale.id;
 elsif p_event_type='charge.dispute.created' then
  if v_tx.paid_at is null then raise exception 'Dispute without verified payment';end if;
  update public.rlg_transactions set status='disputed' where id=v_tx.id;
  update public.rlg_sale_checkout_reservations set status='disputed',updated_at=now() where id=v_sale.id;
  update public.rlg_ambassador_reward_claims set status='disputed',reviewed_at=now()
    where transaction_id=v_tx.id and status in ('pending','approved');
 end if;
 update public.rlg_sale_webhook_events set processing_status='processed',decision=p_event_type where stripe_event_id=p_event_id;
 return 'processed';
end $$;
revoke all on function public.rlg_apply_sale_stripe_webhook(text,text,text,text,uuid,text,text,bigint,text,text,bigint,bigint) from public,anon,authenticated;
grant execute on function public.rlg_apply_sale_stripe_webhook(text,text,text,text,uuid,text,text,bigint,text,text,bigint,bigint) to service_role;
commit;
 or p_connected_account_id !~ '^acct_[A-Za-z0-9]+
 select * into v_sale from public.rlg_sale_checkout_reservations where transaction_id=p_transaction_id for update;
 if not found then raise exception 'Checkout reservation not found';end if;
 select * into v_tx from public.rlg_transactions where id=p_transaction_id for update;
 if v_tx.provider<>'stripe' or v_tx.status not in ('initiated','pending') then raise exception 'Checkout state not eligible';end if;
 if v_sale.stripe_checkout_session_id is not null and v_sale.stripe_checkout_session_id<>p_checkout_session_id
 then raise exception 'Immutable checkout session mismatch';end if;
 update public.rlg_sale_checkout_reservations
 set stripe_checkout_session_id=coalesce(stripe_checkout_session_id,p_checkout_session_id),
 status='checkout_created',updated_at=now() where id=v_sale.id;
 update public.rlg_transactions set stripe_checkout_session_id=coalesce(stripe_checkout_session_id,p_checkout_session_id),
 status='pending' where id=p_transaction_id and status='initiated';
 return 'recorded';
end $$;
revoke all on function public.rlg_record_sale_checkout_session(uuid,text) from public,anon,authenticated;
grant execute on function public.rlg_record_sale_checkout_session(uuid,text) to service_role;

-- All input here is sourced from a verified, raw Stripe event and checked against an immutable checkout reservation.
create or replace function public.rlg_apply_sale_stripe_webhook(
 p_event_id text,p_event_type text,p_object_id text,p_payload_sha256 text,
 p_transaction_id uuid,p_payment_intent_id text,p_charge_id text,
 p_gross_cents bigint,p_currency text,p_destination text,p_application_fee_cents bigint,
 p_cumulative_refunded_cents bigint default 0
) returns text language plpgsql security definer set search_path=public as $$
declare
 v_sale public.rlg_sale_checkout_reservations%rowtype;
 v_tx public.rlg_transactions%rowtype;
 v_event public.rlg_sale_webhook_events%rowtype;
 v_reversed_commission bigint;v_reversed_rewards bigint;
 v_commission_target bigint;v_reward_target bigint;
 v_commission_delta bigint;v_reward_delta bigint;
 v_driver_account public.rlg_driver_accounts%rowtype;
 v_enrollment public.rlg_ambassador_enrollments%rowtype;
 v_rule public.rlg_ambassador_campaign_rules%rowtype;
 v_reward_id uuid;
begin
 if p_event_id !~ '^evt_[A-Za-z0-9]+$' or p_payload_sha256 !~ '^[a-f0-9]{64}$'
 or p_object_id is null or p_object_id='' then raise exception 'Malformed verified Stripe event';end if;
 if p_event_type not in ('payment_intent.succeeded','payment_intent.payment_failed',
 'charge.refunded','charge.dispute.created') then raise exception 'Unsupported sale event';end if;
 if p_currency <> 'usd' or p_gross_cents<=0 or p_gross_cents is null
 or p_application_fee_cents<0 or p_application_fee_cents is null
 or p_cumulative_refunded_cents<0 or p_cumulative_refunded_cents>p_gross_cents
 then raise exception 'Invalid settlement amounts';end if;
 select * into v_sale from public.rlg_sale_checkout_reservations
 where transaction_id=p_transaction_id for update;
 if not found or v_sale.stripe_checkout_session_id is null then
  raise exception 'Unregistered checkout session';
 end if;
 select * into v_tx from public.rlg_transactions where id=p_transaction_id for update;
 if not found or v_tx.provider<>'stripe' or v_tx.pricing_model_snapshot<>'transaction_percentage'
 or v_tx.gross_amount_cents<>p_gross_cents or v_tx.currency<>p_currency
 or v_tx.rlg_commission_cents<>p_application_fee_cents
 or v_tx.stripe_connected_account_id is distinct from p_destination
 then raise exception 'Transaction financial identity mismatch';end if;
 if p_payment_intent_id !~ '^pi_[A-Za-z0-9]+$' then raise exception 'PaymentIntent required';end if;
 if v_tx.stripe_payment_intent_id is not null and v_tx.stripe_payment_intent_id<>p_payment_intent_id
 then raise exception 'PaymentIntent mismatch';end if;
 if p_charge_id is not null and v_tx.stripe_charge_id is not null and v_tx.stripe_charge_id<>p_charge_id
 then raise exception 'Charge identity mismatch';end if;
 insert into public.rlg_sale_webhook_events(stripe_event_id,event_type,object_id,payload_sha256,transaction_id)
 values(p_event_id,p_event_type,p_object_id,p_payload_sha256,p_transaction_id)
 on conflict(stripe_event_id) do nothing;
 select * into v_event from public.rlg_sale_webhook_events where stripe_event_id=p_event_id for update;
 if v_event.payload_sha256<>p_payload_sha256 or v_event.object_id<>p_object_id
 or v_event.event_type<>p_event_type or v_event.transaction_id<>p_transaction_id
 then raise exception 'Stripe event replay identity mismatch';end if;
 if v_event.processing_status<>'received' then return 'replayed';end if;
 if p_event_type='payment_intent.succeeded' then
  if v_tx.status not in ('initiated','pending','paid','partially_refunded','refunded','disputed')
  then raise exception 'Cannot settle cancelled or failed transaction';end if;
  update public.rlg_transactions set
   stripe_payment_intent_id=coalesce(stripe_payment_intent_id,p_payment_intent_id),
   stripe_charge_id=coalesce(stripe_charge_id,p_charge_id),
   status=case when status in ('refunded','partially_refunded','disputed') then status else 'paid' end,
   paid_at=coalesce(paid_at,now()) where id=p_transaction_id;
  update public.rlg_sale_checkout_reservations set status=case when status in ('refunded','partially_refunded','disputed') then status else 'paid' end,
   updated_at=now() where id=v_sale.id;
  if v_tx.rlg_commission_cents>0 then
   insert into public.rlg_commission_ledger(transaction_id,business_id,driver_id,idempotency_key,source_event_id,entry_type,amount_cents,currency)
   values(v_tx.id,v_tx.business_id,v_tx.driver_id,'sale:commission:'||v_tx.id,'sale:'||v_tx.id,'commission_earned',v_tx.rlg_commission_cents,'usd')
   on conflict(idempotency_key) do nothing;
  end if;
  -- Only approved, verified sale rewards can be earned. Never reward the scan or payment attempt.
  if v_tx.driver_id is not null and v_tx.driver_reward_cents>0 and v_tx.refunded_amount_cents=0 then
   select * into v_driver_account from public.rlg_driver_accounts where driver_id=v_tx.driver_id
     and ambassador_reward_approved=true and is_active=true;
   select * into v_enrollment from public.rlg_ambassador_enrollments where driver_id=v_tx.driver_id and status='approved';
   select * into v_rule from public.rlg_ambassador_campaign_rules
    where campaign_code=v_tx.metadata->>'reward_campaign' and is_approved=true
     and eligibility_event='paid_transaction' and active_from<=v_tx.created_at
     and (active_until is null or active_until>v_tx.created_at);
   if v_driver_account.id is not null and v_enrollment.id is not null and v_rule.id is not null
    and v_tx.driver_reward_cents<=v_tx.rlg_commission_cents then
     insert into public.rlg_driver_reward_ledger(transaction_id,referral_id,driver_id,business_id,idempotency_key,source_event_id,entry_type,amount_cents,currency,status,eligible_at,metadata)
     values(v_tx.id,v_tx.referral_id,v_tx.driver_id,v_tx.business_id,'sale:reward:'||v_tx.id,'sale:reward:'||v_tx.id,'reward_earned',v_tx.driver_reward_cents,'usd','pending',
      now()+make_interval(days=>v_driver_account.reward_hold_days),jsonb_build_object('campaign_rule_id',v_rule.id))
     on conflict(idempotency_key) do nothing returning id into v_reward_id;
     if v_reward_id is null then select id into v_reward_id from public.rlg_driver_reward_ledger where idempotency_key='sale:reward:'||v_tx.id;end if;
     insert into public.rlg_ambassador_reward_claims(enrollment_id,campaign_rule_id,source_event_key,transaction_id,reward_ledger_id,status)
     values(v_enrollment.id,v_rule.id,'sale:'||v_tx.id,v_tx.id,v_reward_id,'pending')
     on conflict(campaign_rule_id,source_event_key) do nothing;
   end if;
  end if;
 elsif p_event_type='payment_intent.payment_failed' then
  if v_tx.status in ('initiated','pending') then
   update public.rlg_transactions set status='failed',stripe_payment_intent_id=coalesce(stripe_payment_intent_id,p_payment_intent_id),
    failed_at=coalesce(failed_at,now()) where id=p_transaction_id;
   update public.rlg_sale_checkout_reservations set status='failed',updated_at=now() where id=v_sale.id;
  end if;
 elsif p_event_type='charge.refunded' then
  if v_tx.paid_at is null then raise exception 'Refund without verified paid transaction';end if;
  if p_cumulative_refunded_cents < v_tx.refunded_amount_cents then raise exception 'Stale refund amount';end if;
  v_commission_target=(v_tx.rlg_commission_cents*p_cumulative_refunded_cents+v_tx.gross_amount_cents/2)/v_tx.gross_amount_cents;
  v_reward_target=(v_tx.driver_reward_cents*p_cumulative_refunded_cents+v_tx.gross_amount_cents/2)/v_tx.gross_amount_cents;
  select coalesce(-sum(amount_cents),0) into v_reversed_commission from public.rlg_commission_ledger
   where transaction_id=v_tx.id and entry_type='commission_reversal';
  select coalesce(-sum(amount_cents),0) into v_reversed_rewards from public.rlg_driver_reward_ledger
   where transaction_id=v_tx.id and entry_type='reward_reversal';
  v_commission_delta=v_commission_target-v_reversed_commission;
  v_reward_delta=v_reward_target-v_reversed_rewards;
  if v_commission_delta<0 or v_reward_delta<0 then raise exception 'Refund amount not monotonic';end if;
  if v_commission_delta>0 then
   insert into public.rlg_commission_ledger(transaction_id,business_id,driver_id,idempotency_key,source_event_id,entry_type,amount_cents,currency)
   values(v_tx.id,v_tx.business_id,v_tx.driver_id,'sale:commission_refund:'||p_event_id,'refund:commission:'||p_event_id,'commission_reversal',-v_commission_delta,'usd');
  end if;
  -- Reverse only a reward that was actually earned, not an unearned configured amount.
  if exists(select 1 from public.rlg_driver_reward_ledger where idempotency_key='sale:reward:'||v_tx.id)
     and v_reward_delta>0 then
   insert into public.rlg_driver_reward_ledger(transaction_id,referral_id,driver_id,business_id,idempotency_key,source_event_id,entry_type,amount_cents,currency,status)
   values(v_tx.id,v_tx.referral_id,v_tx.driver_id,v_tx.business_id,'sale:reward_refund:'||p_event_id,'refund:reward:'||p_event_id,
    'reward_reversal',-v_reward_delta,'usd','pending');
  end if;
  update public.rlg_transactions set refunded_amount_cents=p_cumulative_refunded_cents,
   refunded_at=coalesce(refunded_at,now()),
   status=case when p_cumulative_refunded_cents=p_gross_cents then 'refunded' else 'partially_refunded' end
   where id=v_tx.id;
  update public.rlg_sale_checkout_reservations set refunded_amount_cents=p_cumulative_refunded_cents,
   status=case when p_cumulative_refunded_cents=p_gross_cents then 'refunded' else 'partially_refunded' end,updated_at=now()
   where id=v_sale.id;
 elsif p_event_type='charge.dispute.created' then
  if v_tx.paid_at is null then raise exception 'Dispute without verified payment';end if;
  update public.rlg_transactions set status='disputed' where id=v_tx.id;
  update public.rlg_sale_checkout_reservations set status='disputed',updated_at=now() where id=v_sale.id;
  update public.rlg_ambassador_reward_claims set status='disputed',reviewed_at=now()
    where transaction_id=v_tx.id and status in ('pending','approved');
 end if;
 update public.rlg_sale_webhook_events set processing_status='processed',decision=p_event_type where stripe_event_id=p_event_id;
 return 'processed';
end $$;
revoke all on function public.rlg_apply_sale_stripe_webhook(text,text,text,text,uuid,text,text,bigint,text,text,bigint,bigint) from public,anon,authenticated;
grant execute on function public.rlg_apply_sale_stripe_webhook(text,text,text,text,uuid,text,text,bigint,text,text,bigint,bigint) to service_role;
commit;
 then raise exception 'Test checkout and connected account required';end if;
 select * into v_sale from public.rlg_sale_checkout_reservations where transaction_id=p_transaction_id for update;
 if not found then raise exception 'Checkout reservation not found';end if;
 select * into v_tx from public.rlg_transactions where id=p_transaction_id for update;
 if v_tx.provider<>'stripe' or v_tx.status not in ('initiated','pending') then raise exception 'Checkout state not eligible';end if;
 if v_sale.stripe_checkout_session_id is not null and v_sale.stripe_checkout_session_id<>p_checkout_session_id
 then raise exception 'Immutable checkout session mismatch';end if;
 update public.rlg_sale_checkout_reservations
 set stripe_checkout_session_id=coalesce(stripe_checkout_session_id,p_checkout_session_id),
 status='checkout_created',updated_at=now() where id=v_sale.id;
 update public.rlg_transactions set stripe_checkout_session_id=coalesce(stripe_checkout_session_id,p_checkout_session_id),
 status='pending' where id=p_transaction_id and status='initiated';
 return 'recorded';
end $$;
revoke all on function public.rlg_record_sale_checkout_session(uuid,text) from public,anon,authenticated;
grant execute on function public.rlg_record_sale_checkout_session(uuid,text) to service_role;

-- All input here is sourced from a verified, raw Stripe event and checked against an immutable checkout reservation.
create or replace function public.rlg_apply_sale_stripe_webhook(
 p_event_id text,p_event_type text,p_object_id text,p_payload_sha256 text,
 p_transaction_id uuid,p_payment_intent_id text,p_charge_id text,
 p_gross_cents bigint,p_currency text,p_destination text,p_application_fee_cents bigint,
 p_cumulative_refunded_cents bigint default 0
) returns text language plpgsql security definer set search_path=public as $$
declare
 v_sale public.rlg_sale_checkout_reservations%rowtype;
 v_tx public.rlg_transactions%rowtype;
 v_event public.rlg_sale_webhook_events%rowtype;
 v_reversed_commission bigint;v_reversed_rewards bigint;
 v_commission_target bigint;v_reward_target bigint;
 v_commission_delta bigint;v_reward_delta bigint;
 v_driver_account public.rlg_driver_accounts%rowtype;
 v_enrollment public.rlg_ambassador_enrollments%rowtype;
 v_rule public.rlg_ambassador_campaign_rules%rowtype;
 v_reward_id uuid;
begin
 if p_event_id !~ '^evt_[A-Za-z0-9]+$' or p_payload_sha256 !~ '^[a-f0-9]{64}$'
 or p_object_id is null or p_object_id='' then raise exception 'Malformed verified Stripe event';end if;
 if p_event_type not in ('payment_intent.succeeded','payment_intent.payment_failed',
 'charge.refunded','charge.dispute.created') then raise exception 'Unsupported sale event';end if;
 if p_currency <> 'usd' or p_gross_cents<=0 or p_gross_cents is null
 or p_application_fee_cents<0 or p_application_fee_cents is null
 or p_cumulative_refunded_cents<0 or p_cumulative_refunded_cents>p_gross_cents
 then raise exception 'Invalid settlement amounts';end if;
 select * into v_sale from public.rlg_sale_checkout_reservations
 where transaction_id=p_transaction_id for update;
 if not found or v_sale.stripe_checkout_session_id is null then
  raise exception 'Unregistered checkout session';
 end if;
 select * into v_tx from public.rlg_transactions where id=p_transaction_id for update;
 if not found or v_tx.provider<>'stripe' or v_tx.pricing_model_snapshot<>'transaction_percentage'
 or v_tx.gross_amount_cents<>p_gross_cents or v_tx.currency<>p_currency
 or v_tx.rlg_commission_cents<>p_application_fee_cents
 or v_tx.stripe_connected_account_id is distinct from p_destination
 then raise exception 'Transaction financial identity mismatch';end if;
 if p_payment_intent_id !~ '^pi_[A-Za-z0-9]+$' then raise exception 'PaymentIntent required';end if;
 if v_tx.stripe_payment_intent_id is not null and v_tx.stripe_payment_intent_id<>p_payment_intent_id
 then raise exception 'PaymentIntent mismatch';end if;
 if p_charge_id is not null and v_tx.stripe_charge_id is not null and v_tx.stripe_charge_id<>p_charge_id
 then raise exception 'Charge identity mismatch';end if;
 insert into public.rlg_sale_webhook_events(stripe_event_id,event_type,object_id,payload_sha256,transaction_id)
 values(p_event_id,p_event_type,p_object_id,p_payload_sha256,p_transaction_id)
 on conflict(stripe_event_id) do nothing;
 select * into v_event from public.rlg_sale_webhook_events where stripe_event_id=p_event_id for update;
 if v_event.payload_sha256<>p_payload_sha256 or v_event.object_id<>p_object_id
 or v_event.event_type<>p_event_type or v_event.transaction_id<>p_transaction_id
 then raise exception 'Stripe event replay identity mismatch';end if;
 if v_event.processing_status<>'received' then return 'replayed';end if;
 if p_event_type='payment_intent.succeeded' then
  if v_tx.status not in ('initiated','pending','paid','partially_refunded','refunded','disputed')
  then raise exception 'Cannot settle cancelled or failed transaction';end if;
  update public.rlg_transactions set
   stripe_payment_intent_id=coalesce(stripe_payment_intent_id,p_payment_intent_id),
   stripe_charge_id=coalesce(stripe_charge_id,p_charge_id),
   status=case when status in ('refunded','partially_refunded','disputed') then status else 'paid' end,
   paid_at=coalesce(paid_at,now()) where id=p_transaction_id;
  update public.rlg_sale_checkout_reservations set status=case when status in ('refunded','partially_refunded','disputed') then status else 'paid' end,
   updated_at=now() where id=v_sale.id;
  if v_tx.rlg_commission_cents>0 then
   insert into public.rlg_commission_ledger(transaction_id,business_id,driver_id,idempotency_key,source_event_id,entry_type,amount_cents,currency)
   values(v_tx.id,v_tx.business_id,v_tx.driver_id,'sale:commission:'||v_tx.id,'sale:'||v_tx.id,'commission_earned',v_tx.rlg_commission_cents,'usd')
   on conflict(idempotency_key) do nothing;
  end if;
  -- Only approved, verified sale rewards can be earned. Never reward the scan or payment attempt.
  if v_tx.driver_id is not null and v_tx.driver_reward_cents>0 and v_tx.refunded_amount_cents=0 then
   select * into v_driver_account from public.rlg_driver_accounts where driver_id=v_tx.driver_id
     and ambassador_reward_approved=true and is_active=true;
   select * into v_enrollment from public.rlg_ambassador_enrollments where driver_id=v_tx.driver_id and status='approved';
   select * into v_rule from public.rlg_ambassador_campaign_rules
    where campaign_code=v_tx.metadata->>'reward_campaign' and is_approved=true
     and eligibility_event='paid_transaction' and active_from<=v_tx.created_at
     and (active_until is null or active_until>v_tx.created_at);
   if v_driver_account.id is not null and v_enrollment.id is not null and v_rule.id is not null
    and v_tx.driver_reward_cents<=v_tx.rlg_commission_cents then
     insert into public.rlg_driver_reward_ledger(transaction_id,referral_id,driver_id,business_id,idempotency_key,source_event_id,entry_type,amount_cents,currency,status,eligible_at,metadata)
     values(v_tx.id,v_tx.referral_id,v_tx.driver_id,v_tx.business_id,'sale:reward:'||v_tx.id,'sale:reward:'||v_tx.id,'reward_earned',v_tx.driver_reward_cents,'usd','pending',
      now()+make_interval(days=>v_driver_account.reward_hold_days),jsonb_build_object('campaign_rule_id',v_rule.id))
     on conflict(idempotency_key) do nothing returning id into v_reward_id;
     if v_reward_id is null then select id into v_reward_id from public.rlg_driver_reward_ledger where idempotency_key='sale:reward:'||v_tx.id;end if;
     insert into public.rlg_ambassador_reward_claims(enrollment_id,campaign_rule_id,source_event_key,transaction_id,reward_ledger_id,status)
     values(v_enrollment.id,v_rule.id,'sale:'||v_tx.id,v_tx.id,v_reward_id,'pending')
     on conflict(campaign_rule_id,source_event_key) do nothing;
   end if;
  end if;
 elsif p_event_type='payment_intent.payment_failed' then
  if v_tx.status in ('initiated','pending') then
   update public.rlg_transactions set status='failed',stripe_payment_intent_id=coalesce(stripe_payment_intent_id,p_payment_intent_id),
    failed_at=coalesce(failed_at,now()) where id=p_transaction_id;
   update public.rlg_sale_checkout_reservations set status='failed',updated_at=now() where id=v_sale.id;
  end if;
 elsif p_event_type='charge.refunded' then
  if v_tx.paid_at is null then raise exception 'Refund without verified paid transaction';end if;
  if p_cumulative_refunded_cents < v_tx.refunded_amount_cents then raise exception 'Stale refund amount';end if;
  v_commission_target=(v_tx.rlg_commission_cents*p_cumulative_refunded_cents+v_tx.gross_amount_cents/2)/v_tx.gross_amount_cents;
  v_reward_target=(v_tx.driver_reward_cents*p_cumulative_refunded_cents+v_tx.gross_amount_cents/2)/v_tx.gross_amount_cents;
  select coalesce(-sum(amount_cents),0) into v_reversed_commission from public.rlg_commission_ledger
   where transaction_id=v_tx.id and entry_type='commission_reversal';
  select coalesce(-sum(amount_cents),0) into v_reversed_rewards from public.rlg_driver_reward_ledger
   where transaction_id=v_tx.id and entry_type='reward_reversal';
  v_commission_delta=v_commission_target-v_reversed_commission;
  v_reward_delta=v_reward_target-v_reversed_rewards;
  if v_commission_delta<0 or v_reward_delta<0 then raise exception 'Refund amount not monotonic';end if;
  if v_commission_delta>0 then
   insert into public.rlg_commission_ledger(transaction_id,business_id,driver_id,idempotency_key,source_event_id,entry_type,amount_cents,currency)
   values(v_tx.id,v_tx.business_id,v_tx.driver_id,'sale:commission_refund:'||p_event_id,'refund:commission:'||p_event_id,'commission_reversal',-v_commission_delta,'usd');
  end if;
  -- Reverse only a reward that was actually earned, not an unearned configured amount.
  if exists(select 1 from public.rlg_driver_reward_ledger where idempotency_key='sale:reward:'||v_tx.id)
     and v_reward_delta>0 then
   insert into public.rlg_driver_reward_ledger(transaction_id,referral_id,driver_id,business_id,idempotency_key,source_event_id,entry_type,amount_cents,currency,status)
   values(v_tx.id,v_tx.referral_id,v_tx.driver_id,v_tx.business_id,'sale:reward_refund:'||p_event_id,'refund:reward:'||p_event_id,
    'reward_reversal',-v_reward_delta,'usd','pending');
  end if;
  update public.rlg_transactions set refunded_amount_cents=p_cumulative_refunded_cents,
   refunded_at=coalesce(refunded_at,now()),
   status=case when p_cumulative_refunded_cents=p_gross_cents then 'refunded' else 'partially_refunded' end
   where id=v_tx.id;
  update public.rlg_sale_checkout_reservations set refunded_amount_cents=p_cumulative_refunded_cents,
   status=case when p_cumulative_refunded_cents=p_gross_cents then 'refunded' else 'partially_refunded' end,updated_at=now()
   where id=v_sale.id;
 elsif p_event_type='charge.dispute.created' then
  if v_tx.paid_at is null then raise exception 'Dispute without verified payment';end if;
  update public.rlg_transactions set status='disputed' where id=v_tx.id;
  update public.rlg_sale_checkout_reservations set status='disputed',updated_at=now() where id=v_sale.id;
  update public.rlg_ambassador_reward_claims set status='disputed',reviewed_at=now()
    where transaction_id=v_tx.id and status in ('pending','approved');
 end if;
 update public.rlg_sale_webhook_events set processing_status='processed',decision=p_event_type where stripe_event_id=p_event_id;
 return 'processed';
end $$;
revoke all on function public.rlg_apply_sale_stripe_webhook(text,text,text,text,uuid,text,text,bigint,text,text,bigint,bigint) from public,anon,authenticated;
grant execute on function public.rlg_apply_sale_stripe_webhook(text,text,text,text,uuid,text,text,bigint,text,text,bigint,bigint) to service_role;
commit;
