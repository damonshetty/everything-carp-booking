-- 024 (TEST project only): review 5f43ced. Damon approved the TEST-build opt-in and 12-month removal on 1 Nov 2026;
-- whether opted-in anglers' booking names are also cleared at 12 months is still open (Damon to decide) - see the config switch below.
-- Nothing here sends any message.

-- Config switches (one-line changes):
--   update private.settings set value = '6'   where key = 'retention_months_bookings';
--   update private.settings set value = 'off' where key = 'retention_exempt_opted_in';  -- clear opted-in anglers' booking names at 12 months too (reviewer M1)
insert into private.settings (key, value) values
  ('retention_months_bookings', '12'), ('retention_exempt_opted_in', 'on'),
  ('retention_months_outbox', '12'), ('retention_months_waitlist', '12'), ('retention_months_holds', '12'), ('retention_months_claims', '12')
on conflict (key) do nothing;
create or replace function private.setting_int(p_key text, p_default int) returns int language sql stable security definer set search_path = 'public' as $$
  select coalesce((select nullif(value, '')::int from private.settings where key = p_key), p_default) $$;
revoke all on function private.setting_int(text,int) from public, anon, authenticated;

-- S1: name the channel. Consent is per channel (only email offered; SMS would need its own box + wording, Damon's decision).
alter table private.consent_wording add column if not exists channel text not null default 'email' check (channel in ('email','sms'));
insert into private.consent_wording (version, wording, channel) values ('mk-v2', 'Send me news and offers from Everything Carp by email. You can unsubscribe any time.', 'email') on conflict do nothing;
alter table public.marketing_consent add column if not exists channel text not null default 'email' check (channel in ('email','sms'));
alter table public.marketing_consent_log add column if not exists channel text not null default 'email' check (channel in ('email','sms'));
alter table public.marketing_consent drop constraint if exists marketing_consent_pkey;
alter table public.marketing_consent add primary key (user_id, channel);

drop function if exists public.set_marketing_consent(boolean,text,text);
create or replace function public.set_marketing_consent(p_opt_in boolean, p_source text, p_version text default 'mk-v2')
returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare uid uuid := auth.uid(); w text; ch text; was boolean;
begin
  if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if p_source not in ('web','app','account') then raise exception 'bad source'; end if;
  select wording, channel into w, ch from private.consent_wording where version = p_version;
  if w is null then raise exception 'unknown wording version'; end if;
  select opted_in into was from marketing_consent where user_id = uid and channel = ch;
  insert into marketing_consent as m (user_id, channel, opted_in, wording_version, source, consented_at, withdrawn_at)
    values (uid, ch, p_opt_in, p_version, p_source, case when p_opt_in then now() end, case when not p_opt_in then now() end)
  on conflict (user_id, channel) do update set opted_in = p_opt_in, wording_version = p_version, source = p_source, updated_at = now(),
    consented_at = case when p_opt_in then now() else m.consented_at end, withdrawn_at = case when not p_opt_in then now() else m.withdrawn_at end,
    -- S7: a fresh unsubscribe token each time someone opts (back) in, so old forwarded links stop working
    unsubscribe_token = case when p_opt_in and not coalesce(was, false) then gen_random_uuid() else m.unsubscribe_token end;
  insert into marketing_consent_log (user_id, channel, opted_in, wording_version, source, wording) values (uid, ch, p_opt_in, p_version, p_source, w);
  return jsonb_build_object('ok', true, 'opted_in', p_opt_in, 'channel', ch);
end $$;
revoke all on function public.set_marketing_consent(boolean,text,text) from public, anon;
grant execute on function public.set_marketing_consent(boolean,text,text) to authenticated;

-- S3 + S7: unsubscribe log row carries the full wording; the token is rotated after use.
create or replace function public.unsubscribe_by_token(p_token uuid) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare m marketing_consent;
begin
  update marketing_consent set opted_in = false, withdrawn_at = case when opted_in then now() else withdrawn_at end, source = 'unsubscribe_link', updated_at = now(),
      unsubscribe_token = gen_random_uuid()
    where unsubscribe_token = p_token returning * into m;
  if not found then return jsonb_build_object('ok', false); end if;
  insert into marketing_consent_log (user_id, channel, opted_in, wording_version, source, wording)
    values (m.user_id, m.channel, false, m.wording_version, 'unsubscribe_link', (select wording from private.consent_wording where version = m.wording_version));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.unsubscribe_by_token(uuid) from public;
grant execute on function public.unsubscribe_by_token(uuid) to anon, authenticated;

create or replace function private.marketing_audience() returns table (user_id uuid, email text, unsubscribe_token uuid)
language sql security definer set search_path = 'public' as $$
  select m.user_id, u.email::text, m.unsubscribe_token from marketing_consent m join auth.users u on u.id = m.user_id where m.opted_in and m.channel = 'email' $$;
revoke all on function private.marketing_audience() from public, anon, authenticated;

-- S8: unknown source / entered_by_venue defaults to venue-owned (never marketing).
alter table public.bookings drop column if exists data_owner;
alter table public.bookings add column data_owner text generated always as
  (case when coalesce(entered_by_venue, true) or coalesce(source, '') <> 'online' then 'venue' else 'everything_carp' end) stored;
comment on column public.bookings.data_owner is 'venue = venue-entered/imported/unknown: venue''s own data, never in Everything Carp marketing. everything_carp = online booking.';

-- Retention, driven by the switches above. Idempotent.
create or replace function private.anonymise_old_bookings(p_today date default current_date) returns int
language plpgsql security definer set search_path = 'public' as $$
declare n int; months int := private.setting_int('retention_months_bookings', 12);
  exempt boolean := coalesce((select value from private.settings where key = 'retention_exempt_opted_in'), 'on') = 'on';
begin
  with t as (
    select b.id from bookings b
    where b.anonymised_at is null and upper(b.nights) + make_interval(months => months) <= p_today
      and (not exempt or b.data_owner = 'venue' or b.user_id is null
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

-- S5: other personal data. Returns counts per table. Idempotent.
create or replace function private.retention_other(p_today date default current_date) returns jsonb
language plpgsql security definer set search_path = 'public' as $$
declare r jsonb := '{}'; n int;
  mo int := private.setting_int('retention_months_outbox', 12); mw int := private.setting_int('retention_months_waitlist', 12);
  mh int := private.setting_int('retention_months_holds', 12); mc int := private.setting_int('retention_months_claims', 12);
begin
  -- outbox: N months after the stay (or after creation if not tied to a booking)
  delete from message_outbox o where coalesce((select upper(b.nights) from bookings b where b.id = o.booking_id), o.created_at::date) + make_interval(months => mo) <= p_today;
  get diagnostics n = row_count; r := r || jsonb_build_object('outbox_deleted', n);
  -- waitlist: N months after the wanted dates; delete (it only exists for the person)
  delete from waitlist w where upper(w.nights) + make_interval(months => mw) <= p_today;
  get diagnostics n = row_count; r := r || jsonb_build_object('waitlist_deleted', n);
  -- holds: kept for double-booking history, but unlink the person N months after the dates
  update holds set user_id = null where user_id is not null and upper(nights) + make_interval(months => mh) <= p_today;
  get diagnostics n = row_count; r := r || jsonb_build_object('holds_unlinked', n);
  -- claim codes and claim logs (venue contact + who asked): delete after N months; the claim decision itself stays
  delete from claim_code_outbox where created_at::date + make_interval(months => mc) <= p_today;
  get diagnostics n = row_count; r := r || jsonb_build_object('claim_codes_deleted', n);
  delete from venue_claim_log where at::date + make_interval(months => mc) <= p_today;
  get diagnostics n = row_count; r := r || jsonb_build_object('claim_log_deleted', n);
  return r;
end $$;
revoke all on function private.retention_other(date) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('retention-anonymise', 'retention-other');
    perform cron.schedule('retention-anonymise', '15 3 * * *', 'select private.anonymise_old_bookings()');
    perform cron.schedule('retention-other', '25 3 * * *', 'select private.retention_other()');
  end if;
end $$;
