-- Disposable local QA only. No hosted migration, merchant enrollment or financial effect.
begin;
create table public.rlg_merchant_checkin_grants_qa (
  id uuid primary key default gen_random_uuid(),
  test_run_id uuid not null,
  business_slug text not null check (business_slug ~ '^[a-z0-9][a-z0-9-]{0,99}$'),
  week_start date not null check (extract(isodow from week_start)=1),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at>created_at and expires_at<=created_at+interval '7 days')
);
alter table public.rlg_merchant_checkin_grants_qa enable row level security;
revoke all on public.rlg_merchant_checkin_grants_qa from public, anon, authenticated, rlg_qa_auditor, service_role;
-- Only the disposable database owner provisions grants. The server may read and revoke;
-- UPDATE on revoked_at also permits the row lock during the authoritative insert guard.
grant select, update (revoked_at) on public.rlg_merchant_checkin_grants_qa to service_role;
create function public.rlg_merchant_grant_revoke_only_qa() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  if old.revoked_at is not null or new.revoked_at is null then raise exception 'Grant revocation is irreversible' using errcode='42501'; end if;
  new.revoked_at=statement_timestamp();
  return new;
end $$;
revoke all on function public.rlg_merchant_grant_revoke_only_qa() from public, anon, authenticated, rlg_qa_auditor;
grant execute on function public.rlg_merchant_grant_revoke_only_qa() to service_role;
create trigger rlg_merchant_grant_revoke_only_qa before update on public.rlg_merchant_checkin_grants_qa for each row execute function public.rlg_merchant_grant_revoke_only_qa();

create table public.rlg_merchant_checkins_qa (
  grant_id uuid not null references public.rlg_merchant_checkin_grants_qa(id),
  test_run_id uuid not null,
  business_slug text not null,
  week_start date not null,
  mentions integer check (mentions between 0 and 10000),
  visits integer check (visits between 0 and 10000),
  inquiries integer check (inquiries between 0 and 10000),
  satisfaction integer check (satisfaction between 1 and 5),
  continue_intent text check (continue_intent in ('yes','maybe','no')),
  subscribe_intent text check (subscribe_intent in ('yes','maybe','no')),
  created_at timestamptz not null default statement_timestamp(),
  primary key (test_run_id,business_slug,week_start),
  check (mentions is not null or visits is not null or inquiries is not null or satisfaction is not null or continue_intent is not null or subscribe_intent is not null)
);
alter table public.rlg_merchant_checkins_qa enable row level security;
revoke all on public.rlg_merchant_checkins_qa from public, anon, authenticated, rlg_qa_auditor, service_role;
grant select, insert on public.rlg_merchant_checkins_qa to service_role;
create function public.rlg_merchant_checkin_authority_qa() returns trigger
language plpgsql security invoker set search_path=public,pg_temp as $$
declare g public.rlg_merchant_checkin_grants_qa%rowtype;
begin
  select * into g from public.rlg_merchant_checkin_grants_qa where id=new.grant_id for share;
  if not found or g.revoked_at is not null or g.expires_at<=statement_timestamp() or g.created_at>statement_timestamp()
    or new.test_run_id is distinct from g.test_run_id or new.business_slug is distinct from g.business_slug or new.week_start is distinct from g.week_start
    or (g.week_start+7)::timestamp at time zone 'UTC' > statement_timestamp()
    or (g.week_start+7)::timestamp at time zone 'UTC' < statement_timestamp()-interval '30 days'
    or not exists(select 1 from public.rlg_public_verified_businesses b where b.slug=g.business_slug)
    then raise exception 'Current merchant grant required' using errcode='42501';
  end if;
  new.created_at=statement_timestamp();
  return new;
end $$;
revoke all on function public.rlg_merchant_checkin_authority_qa() from public, anon, authenticated, rlg_qa_auditor;
grant execute on function public.rlg_merchant_checkin_authority_qa() to service_role;
create trigger rlg_merchant_checkin_authority_qa before insert on public.rlg_merchant_checkins_qa for each row execute function public.rlg_merchant_checkin_authority_qa();
commit;
