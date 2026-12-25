-- Candidate ONLY: isolated Preview database after explicit environment review.
-- Not a production migration. No account provisioning, real data, or financial changes.
begin;
create table public.rlg_merchant_account_memberships_preview (
  user_id uuid primary key references auth.users(id) on delete cascade,
  business_id uuid not null references public.rlg_businesses(id) on delete cascade,
  active boolean not null default false,
  verified_at timestamptz not null,
  verified_by uuid not null references auth.users(id),
  revoked_at timestamptz,
  check (verified_by<>user_id),
  check (revoked_at is null or active=false)
);
alter table public.rlg_merchant_account_memberships_preview enable row level security;
revoke all on public.rlg_merchant_account_memberships_preview from public, anon, authenticated, service_role;
grant select(user_id,business_id,active) on public.rlg_merchant_account_memberships_preview to authenticated;
create policy merchant_preview_own_active_membership on public.rlg_merchant_account_memberships_preview
for select to authenticated
using ((select auth.uid())=user_id and active=true and revoked_at is null
  and (select auth.jwt()->>'is_anonymous')='false');
-- Only a separately authorized database administrator provisions/revokes verified
-- membership. An authenticated merchant cannot create, edit, or delete a grant.
commit;
