-- Passenger feedback is not a financial conversion or rewarded scan.
begin;
create extension if not exists pgcrypto;
create table if not exists public.rlg_passenger_feedback (
 id uuid primary key default gen_random_uuid(),
 useful boolean,
 easy_to_use boolean,
 relevant boolean,
 rating smallint check (rating between 1 and 5),
 category text check (length(category) <= 80),
 requested_categories text check (length(requested_categories) <= 500),
 improvement text check (length(improvement) <= 1000),
 comments text check (length(comments) <= 1000),
 driver_id uuid references public.drivers(id) on delete set null,
 campaign_code text check (length(campaign_code) <= 80),
 abuse_fingerprint text not null,
 created_at timestamptz not null default now()
);
create index if not exists rlg_passenger_feedback_created_idx on public.rlg_passenger_feedback(created_at desc);
create index if not exists rlg_passenger_feedback_driver_idx on public.rlg_passenger_feedback(driver_id,created_at desc);
alter table public.rlg_passenger_feedback enable row level security;
revoke all on public.rlg_passenger_feedback from anon, authenticated, public;
grant all on public.rlg_passenger_feedback to service_role;
-- Submission is service-role-only, rate limited under a per-fingerprint advisory lock.
create or replace function public.rlg_submit_passenger_feedback(
 p_useful boolean,p_easy_to_use boolean,p_relevant boolean,p_rating smallint,
 p_category text,p_requested_categories text,p_improvement text,p_comments text,
 p_driver_slug text,p_campaign_code text,p_abuse_fingerprint text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_driver_id uuid;
begin
 if length(coalesce(p_abuse_fingerprint,'')) <> 64 or p_abuse_fingerprint !~ '^[0-9a-f]{64}$' then
  raise exception 'Invalid feedback source';
 end if;
 if p_rating is not null and (p_rating < 1 or p_rating > 5) then raise exception 'Invalid rating'; end if;
 if length(coalesce(p_category,'')) > 80 or length(coalesce(p_requested_categories,'')) > 500
 or length(coalesce(p_improvement,'')) > 1000 or length(coalesce(p_comments,'')) > 1000
 or length(coalesce(p_campaign_code,'')) > 80 then raise exception 'Feedback too long'; end if;
 if p_useful is null and p_easy_to_use is null and p_relevant is null and p_rating is null
 and nullif(trim(coalesce(p_requested_categories,'')),'') is null
 and nullif(trim(coalesce(p_improvement,'')),'') is null and nullif(trim(coalesce(p_comments,'')),'') is null
 then raise exception 'Empty feedback'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_abuse_fingerprint,0));
 if (select count(*) from public.rlg_passenger_feedback where abuse_fingerprint=p_abuse_fingerprint
     and created_at > now() - interval '1 hour') >= 3 then
  raise exception 'Feedback rate limit reached';
 end if;
 select id into v_driver_id from public.drivers where driver_slug = nullif(trim(coalesce(p_driver_slug,'')),'') and status='active' limit 1;
 insert into public.rlg_passenger_feedback
  (useful,easy_to_use,relevant,rating,category,requested_categories,improvement,comments,driver_id,campaign_code,abuse_fingerprint)
 values (p_useful,p_easy_to_use,p_relevant,p_rating,nullif(trim(p_category),''),
 nullif(trim(p_requested_categories),''),nullif(trim(p_improvement),''),nullif(trim(p_comments),''),
 v_driver_id,nullif(trim(p_campaign_code),''),p_abuse_fingerprint) returning id into v_id;
 return v_id;
end $$;
revoke all on function public.rlg_submit_passenger_feedback(boolean,boolean,boolean,smallint,text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.rlg_submit_passenger_feedback(boolean,boolean,boolean,smallint,text,text,text,text,text,text,text) to service_role;
commit;
