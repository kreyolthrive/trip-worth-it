-- Review-only SQL. Never apply to production. No publication or financial writes.
begin;
create table public.rlg_business_nominations_preview (
 id uuid primary key default gen_random_uuid(),
 business_name text not null check(length(trim(business_name)) between 1 and 140),
 city text not null check(length(trim(city)) between 1 and 100),
 county text not null check(county in ('Miami-Dade','Broward')),
 state_code text not null default 'FL' check(state_code='FL'),
 category text not null check(category in ('Creative Experiences','Artisan & Boutique','Books, Music & Culture','Beauty & Self-Care','Specialty Gifts','Nature & Adventure','Other non-food business')),
 public_website text not null check(length(public_website)<=500 and public_website like 'https://%'),
 reason text not null check(length(trim(reason)) between 20 and 600),
 created_at timestamptz not null default now()
);
create unique index rlg_nomination_preview_dedupe on public.rlg_business_nominations_preview
 (lower(trim(business_name)), lower(trim(city)), county, state_code);
alter table public.rlg_business_nominations_preview enable row level security;
revoke all on public.rlg_business_nominations_preview from public, anon, authenticated, service_role;
create table public.rlg_excellence_reviews_preview (
 id uuid primary key default gen_random_uuid(),
 nomination_id uuid not null references public.rlg_business_nominations_preview(id),
 reviewed_at timestamptz not null default now(),
 reviewer_id uuid not null references auth.users(id),
 quality int not null check(quality between 0 and 5),
 experience int not null check(experience between 0 and 5),
 distinctiveness int not null check(distinctiveness between 0 and 5),
 independence int not null check(independence between 0 and 5),
 professionalism int not null check(professionalism between 0 and 5),
 discovery int not null check(discovery between 0 and 5),
 identity_verified boolean not null,
 operating_verified boolean not null,
 geography_verified boolean not null,
 independent_verified boolean not null,
 credentials_cleared boolean not null,
 consent_verified boolean not null,
 evidence text not null check(length(trim(evidence)) between 20 and 4000),
 founder_story text check(length(founder_story)<=1200),
 score int generated always as (5*quality+4*experience+4*distinctiveness+3*independence+2*professionalism+2*discovery) stored,
 decision text not null check(decision in ('needs_review','declined','qualified')),
 check(decision<>'qualified' or (5*quality+4*experience+4*distinctiveness+3*independence+2*professionalism+2*discovery>=75
   and identity_verified and operating_verified and geography_verified and independent_verified and credentials_cleared and consent_verified))
);
alter table public.rlg_excellence_reviews_preview enable row level security;
revoke all on public.rlg_excellence_reviews_preview from public, anon, authenticated, service_role;
create function public.rlg_submit_nomination_preview(p_name text,p_city text,p_county text,p_category text,p_website text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(834210226);
 if exists(select 1 from public.rlg_business_nominations_preview where lower(trim(business_name))=lower(trim(p_name)) and lower(trim(city))=lower(trim(p_city)) and county=p_county and state_code='FL') then return; end if;
 if (select count(*) from public.rlg_business_nominations_preview where created_at >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC')>=100 then
   raise exception 'queue capacity reached' using errcode='P0001';
 end if;
 insert into public.rlg_business_nominations_preview(business_name,city,county,category,public_website,reason)
 values(trim(p_name),trim(p_city),p_county,p_category,trim(p_website),trim(p_reason));
end $$;
revoke all on function public.rlg_submit_nomination_preview(text,text,text,text,text,text) from public, anon, authenticated, service_role;
grant execute on function public.rlg_submit_nomination_preview(text,text,text,text,text,text) to service_role;
commit;
