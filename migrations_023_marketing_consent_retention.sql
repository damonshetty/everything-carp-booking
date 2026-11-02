-- 023 (TEST project only): marketing opt-in consent, withdraw/unsubscribe, 12-month anonymisation of booking personal details.
-- Nothing here sends any message. Damon approved the TEST-build opt-in and 12-month removal on 1 Nov 2026; whether opted-in anglers' booking names are also cleared at 12 months is still open (Damon to decide).

-- 1) Consent: one row per angler account. Anglers can read their own row; changes only through RPCs. Venues have no access.
create table if not exists public.marketing_consent (
  user_id uuid primary key references auth.users on delete cascade,
  opted_in boolean not null default false,
  wording_version text not null,
  source text not null check (source in ('web','app','unsubscribe_link','account')),
  consented_at timestamptz,            -- when they last ticked yes
  withdrawn_at timestamptz,            -- when they last said no
  updated_at timestamptz not null default now(),
  unsubscribe_token uuid not null unique default gen_random_uuid()
);
create table if not exists public.marketing_consent_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  opted_in boolean not null, wording_version text not null, source text not null, wording text,
  at timestamptz not null default now());
create index if not exists marketing_consent_log_user on public.marketing_consent_log (user_id);
alter table public.marketing_consent enable row level security;
alter table public.marketing_consent_log enable row level security;
revoke all on public.marketing_consent, public.marketing_consent_log from anon, authenticated;
grant select on public.marketing_consent, public.marketing_consent_log to authenticated;
drop policy if exists mc_own on public.marketing_consent;
create policy mc_own on public.marketing_consent for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists mcl_own on public.marketing_consent_log;
create policy mcl_own on public.marketing_consent_log for select to authenticated using (user_id = (select auth.uid()));

-- Wording versions we accept (so stored version always maps to exact text shown).
create table if not exists private.consent_wording (version text primary key, wording text not null);
insert into private.consent_wording values ('mk-v1', 'Send me news and offers from Everything Carp. You can unsubscribe any time.') on conflict do nothing;

create or replace function public.set_marketing_consent(p_opt_in boolean, p_source text, p_version text default 'mk-v1')
returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare uid uuid := auth.uid(); w text;
begin
  if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_source not in ('web','app','account') then raise exception 'bad source'; end if;
  select wording into w from private.consent_wording where version = p_version;
  if w is null then raise exception 'unknown wording version'; end if;
  insert into marketing_consent as m (user_id, opted_in, wording_version, source, consented_at, withdrawn_at)
    values (uid, p_opt_in, p_version, p_source, case when p_opt_in then now() end, case when not p_opt_in then now() end)
  on conflict (user_id) do update set opted_in = p_opt_in, wording_version = p_version, source = p_source, updated_at = now(),
    consented_at = case when p_opt_in then now() else m.consented_at end, withdrawn_at = case when not p_opt_in then now() else m.withdrawn_at end;
  insert into marketing_consent_log (user_id, opted_in, wording_version, source, wording) values (uid, p_opt_in, p_version, p_source, w);
  return jsonb_build_object('ok', true, 'opted_in', p_opt_in);
end $$;
revoke all on function public.set_marketing_consent(boolean,text,text) from public, anon;
grant execute on function public.set_marketing_consent(boolean,text,text) to authenticated;

-- Tokenised unsubscribe for links in future messages (no sending here). Works signed out; reveals nothing about the person.
create or replace function public.unsubscribe_by_token(p_token uuid) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare m marketing_consent;
begin
  update marketing_consent set opted_in = false, withdrawn_at = case when opted_in then now() else withdrawn_at end, source = 'unsubscribe_link', updated_at = now()
    where unsubscribe_token = p_token returning * into m;
  if not found then return jsonb_build_object('ok', false); end if;
  insert into marketing_consent_log (user_id, opted_in, wording_version, source) values (m.user_id, false, m.wording_version, 'unsubscribe_link');
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.unsubscribe_by_token(uuid) from public;
grant execute on function public.unsubscribe_by_token(uuid) to anon, authenticated;

-- 2) Who owns the personal data on a booking. Venue-entered/imported bookings are the venue's data, never on our marketing list.
alter table public.bookings add column if not exists data_owner text generated always as
  (case when entered_by_venue or source <> 'online' then 'venue' else 'everything_carp' end) stored;
alter table public.bookings add column if not exists anonymised_at timestamptz;
comment on column public.bookings.data_owner is 'venue = venue-entered (phone/cash/import): venue''s own data, never in Everything Carp marketing. everything_carp = online booking.';

-- Marketing audience: ONLY opted-in accounts. Built from consent, not from bookings, so diary names can never get in. Not callable by anglers/venues.
create or replace function private.marketing_audience() returns table (user_id uuid, email text, unsubscribe_token uuid)
language sql security definer set search_path = 'public' as $$
  select m.user_id, u.email::text, m.unsubscribe_token from marketing_consent m join auth.users u on u.id = m.user_id where m.opted_in $$;
revoke all on function private.marketing_audience() from public, anon, authenticated;

-- 3) Retention: 12 months after the fishing date (departure day), strip names/phone/notes. Dates and amounts stay. Idempotent.
create or replace function private.anonymise_old_bookings(p_today date default current_date) returns int
language plpgsql security definer set search_path = 'public' as $$
declare n int;
begin
  with t as (
    select b.id from bookings b
    where b.anonymised_at is null and upper(b.nights) + interval '12 months' <= p_today
      and (b.data_owner = 'venue' or b.user_id is null
           or not exists (select 1 from marketing_consent m where m.user_id = b.user_id and m.opted_in))
    for update of b skip locked),
  u as (update bookings b set customer_name = null, anonymised_at = now(),
          party = coalesce((select jsonb_agg(jsonb_build_object('name', 'Removed', 'type', e->>'type')) from jsonb_array_elements(b.party) e), '[]')
        from t where b.id = t.id returning b.id),
  p as (update booking_venue_private v set phone = null, notes = null from u where v.booking_id = u.id returning 1)
  select count(*) into n from u;
  return n;
end $$;
revoke all on function private.anonymise_old_bookings(date) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'retention-anonymise';
    perform cron.schedule('retention-anonymise', '15 3 * * *', 'select private.anonymise_old_bookings()');
  end if;
end $$;
