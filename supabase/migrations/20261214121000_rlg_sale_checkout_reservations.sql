-- Test-only sale checkout registration. No merchant economic defaults are authorized.
-- Existing transactions, referrals, merchant accounts and ledgers stay authoritative.
begin;
-- Existing numerical defaults in prior migrations are NOT commercial authorizations.
alter table public.rlg_merchant_accounts
 add column if not exists sale_commission_approved boolean not null default false;
alter table public.rlg_driver_accounts
 add column if not exists ambassador_reward_approved boolean not null default false;
create table if not exists public.rlg_sale_offers (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.rlg_businesses(id) on delete restrict,
 title text not null check (length(title) between 1 and 120),
 description text not null check(length(description) between 1 and 200),
 amount_cents bigint not null check(amount_cents > 0),
 currency text not null default 'usd' check(currency='usd'),
 approved_at timestamptz,
 is_active boolean not null default false,
 created_at timestamptz not null default now()
);
create table if not exists public.rlg_sale_checkout_reservations (
 id uuid primary key default gen_random_uuid(),
 transaction_id uuid not null unique references public.rlg_transactions(id) on delete restrict,
 referral_id uuid not null references public.rlg_referrals(id) on delete restrict,
 offer_id uuid not null references public.rlg_sale_offers(id) on delete restrict,
 stripe_checkout_session_id text unique,
 checkout_key text not null unique,
 status text not null default 'reserved' check(status in ('reserved','checkout_created','paid','failed','cancelled','partially_refunded','refunded','disputed')),
 refunded_amount_cents bigint not null default 0 check(refunded_amount_cents >= 0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(referral_id,offer_id)
);
create index if not exists rlg_sale_checkout_status_idx on public.rlg_sale_checkout_reservations(status,created_at);
alter table public.rlg_sale_offers enable row level security;
alter table public.rlg_sale_checkout_reservations enable row level security;
revoke all on public.rlg_sale_offers,public.rlg_sale_checkout_reservations from public,anon,authenticated;
grant all on public.rlg_sale_offers,public.rlg_sale_checkout_reservations to service_role;
create or replace function public.rlg_reserve_sale_checkout(p_referral_token uuid,p_offer_id uuid)
returns table(transaction_id uuid,business_name text,description text,amount_cents bigint,currency text,commission_bps integer,agreement_version text,agreement_accepted_at timestamptz,connected_account_id text,checkout_key text,existing_session_id text)
language plpgsql security definer set search_path=public as $$
declare v_ref public.rlg_referrals%rowtype;v_offer public.rlg_sale_offers%rowtype;v_merchant public.rlg_merchant_accounts%rowtype;v_business public.rlg_businesses%rowtype;
v_account public.rlg_driver_accounts%rowtype;v_rule public.rlg_ambassador_campaign_rules%rowtype;v_driver_reward bigint:=0;v_reward_bps integer;v_commission bigint;v_tx uuid;v_checkout text;v_saved public.rlg_transactions%rowtype;
begin
 select * into v_ref from public.rlg_referrals where attribution_token=p_referral_token for update;
 if not found or v_ref.status not in ('engaged','qualified','booking_started','checkout_started') or
 (v_ref.attribution_expires_at is not null and v_ref.attribution_expires_at <= now()) then raise exception 'Referral not eligible'; end if;
 select * into v_offer from public.rlg_sale_offers where id=p_offer_id and is_active=true and approved_at is not null and business_id=v_ref.business_id;
 if not found then raise exception 'Approved sale offer not found';end if;
 select * into v_merchant from public.rlg_merchant_accounts where business_id=v_ref.business_id;
 if not found or v_merchant.is_active is distinct from true or v_merchant.charges_enabled is distinct from true
  or v_merchant.pricing_model <> 'transaction_percentage' or v_merchant.sale_commission_approved is distinct from true or v_merchant.agreement_version is null
  or v_merchant.agreement_accepted_at is null or v_merchant.agreement_accepted_at > now()
  or v_merchant.stripe_account_id is null or v_merchant.onboarding_status <> 'complete' or v_merchant.payouts_enabled is distinct from true
 then raise exception 'Merchant not approved for connected sale checkout';end if;
 select * into v_business from public.rlg_businesses where id=v_ref.business_id and is_active=true;
 if not found then raise exception 'Inactive business';end if;
 v_commission:=(v_offer.amount_cents*v_merchant.commission_bps+5000)/10000;
 -- Snapshot only explicitly approved campaign rewards; no reward is earned until verified payment.
 v_reward_bps:=null;
 if v_ref.driver_id is not null then
   select * into v_account from public.rlg_driver_accounts where driver_id=v_ref.driver_id
    and is_active=true and ambassador_reward_approved=true;
   if found and exists(select 1 from public.rlg_ambassador_enrollments e
      where e.driver_id=v_ref.driver_id and e.status='approved') then
     select * into v_rule from public.rlg_ambassador_campaign_rules
      where campaign_code=v_ref.campaign and eligibility_event='paid_transaction'
      and is_approved=true and active_from <= now()
      and (active_until is null or active_until>now());
     if found then
       if v_rule.reward_type='commission_share' then
         v_driver_reward:=(v_commission*v_rule.reward_bps+5000)/10000;
         v_reward_bps:=v_rule.reward_bps;
       elsif v_rule.reward_type='fixed' then
         v_driver_reward:=v_rule.reward_cents;
       end if;
       if v_driver_reward>v_commission then raise exception 'Reward exceeds approved platform commission'; end if;
     end if;
   end if;
 end if;
 select r.id, s.stripe_checkout_session_id into v_tx,v_checkout
 from public.rlg_sale_checkout_reservations s join public.rlg_transactions r on r.id=s.transaction_id
 where s.referral_id=v_ref.id and s.offer_id=v_offer.id;
 if v_tx is null then
  insert into public.rlg_transactions(referral_id,business_id,driver_id,idempotency_key,provider,pricing_model_snapshot,currency,
  gross_amount_cents,commission_bps_snapshot,rlg_commission_cents,driver_reward_bps_snapshot,driver_reward_cents,status,metadata)
  values(v_ref.id,v_ref.business_id,v_ref.driver_id,'sale_checkout:'||v_ref.id||':'||v_offer.id,'stripe','transaction_percentage','usd',
   v_offer.amount_cents,v_merchant.commission_bps,v_commission,v_reward_bps,v_driver_reward,'initiated',
   jsonb_build_object('offer_id',v_offer.id,'agreement_version',v_merchant.agreement_version,'checkout_model','destination_charge','connected_account_id',v_merchant.stripe_account_id,'agreement_accepted_at',v_merchant.agreement_accepted_at,'reward_campaign',case when v_driver_reward>0 then v_ref.campaign else null end))
  returning id into v_tx;
  insert into public.rlg_sale_checkout_reservations(transaction_id,referral_id,offer_id,checkout_key)
  values(v_tx,v_ref.id,v_offer.id,'rlg:checkout:'||v_tx);
 end if;
 select * into v_saved from public.rlg_transactions where id=v_tx;
 if v_saved.gross_amount_cents <> v_offer.amount_cents
  or v_saved.commission_bps_snapshot <> v_merchant.commission_bps
  or v_saved.rlg_commission_cents <> v_commission
  or v_saved.driver_reward_cents <> v_driver_reward
  or v_saved.metadata->>'agreement_version' is distinct from v_merchant.agreement_version
  or v_saved.metadata->>'connected_account_id' is distinct from v_merchant.stripe_account_id
  or v_saved.metadata->>'agreement_accepted_at' is distinct from to_jsonb(v_merchant.agreement_accepted_at)#>>'{}'
 then raise exception 'Checkout economic snapshot changed since reservation'; end if;
 return query select v_tx,v_business.business_name,v_offer.description,v_saved.gross_amount_cents,v_saved.currency,v_saved.commission_bps_snapshot,
 v_merchant.agreement_version,v_merchant.agreement_accepted_at,v_merchant.stripe_account_id,'rlg:checkout:'||v_tx,v_checkout;
end $$;
revoke all on function public.rlg_reserve_sale_checkout(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rlg_reserve_sale_checkout(uuid,uuid) to service_role;
commit;
