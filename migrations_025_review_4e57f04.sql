-- 025 (TEST project only): review 4e57f04. Nothing here sends any message.
-- M1: test-build safe default. Opted-in anglers are NOT exempt from the 12-month removal unless the setting is exactly 'on'.
--     Damon's decision is still open; it's a one-line switch:
--     update private.settings set value = 'on' where key = 'retention_exempt_opted_in';  -- keep opted-in anglers' booking names
update private.settings set value = 'off' where key = 'retention_exempt_opted_in';
insert into private.settings (key, value) values ('retention_exempt_opted_in', 'off') on conflict (key) do nothing;

-- S2: internal alerts (never sent anywhere). Admins read them on /admin/alerts.
create table if not exists public.ops_alerts (
  id bigint generated always as identity primary key, at timestamptz not null default now(),
  level text not null check (level in ('warning','error')), source text not null, message text not null, detail jsonb not null default '{}');
alter table public.ops_alerts enable row level security;
revoke all on public.ops_alerts from anon, authenticated; grant select on public.ops_alerts to authenticated;
drop policy if exists ops_alerts_admin on public.ops_alerts;
create policy ops_alerts_admin on public.ops_alerts for select to authenticated using ((select public.am_i_admin()));
create or replace function private.alert(p_level text, p_source text, p_message text, p_detail jsonb default '{}') returns void
language sql security definer set search_path = 'public' as $$ insert into ops_alerts (level, source, message, detail) values (p_level, p_source, p_message, p_detail) $$;
revoke all on function private.alert(text,text,text,jsonb) from public, anon, authenticated;

-- M2: retention periods must be whole numbers 1-24; anything else falls back to 12 and raises a warning alert.
create or replace function private.setting_months(p_key text) returns int language plpgsql volatile security definer set search_path = 'public' as $$
declare v text := (select value from private.settings where key = p_key);
begin
  if v ~ '^\s*[0-9]{1,3}\s*$' and trim(v)::int between 1 and 24 then return trim(v)::int; end if;
  perform private.alert('warning', 'retention', 'Invalid retention setting, using 12 months', jsonb_build_object('key', p_key, 'value', v));
  return 12;
end $$;
revoke all on function private.setting_months(text) from public, anon, authenticated;

create or replace function private.anonymise_old_bookings(p_today date default current_date) returns int
language plpgsql security definer set search_path = 'public' as $$
declare n int; months int := private.setting_months('retention_months_bookings');
  exempt boolean := coalesce((select value from private.settings where key = 'retention_exempt_opted_in'), 'off') = 'on';  -- M1: exempt ONLY when explicitly 'on'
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

create or replace function private.retention_other(p_today date default current_date) returns jsonb
language plpgsql security definer set search_path = 'public' as $$
declare r jsonb := '{}'; n int;
  mo int := private.setting_months('retention_months_outbox'); mw int := private.setting_months('retention_months_waitlist');
  mh int := private.setting_months('retention_months_holds'); mc int := private.setting_months('retention_months_claims');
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

-- S2: nightly runner. A failing step is recorded as an error alert and doesn't stop the other step.
create or replace function private.run_retention(p_today date default current_date) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare r jsonb := '{}'; n int; o jsonb;
begin
  begin n := private.anonymise_old_bookings(p_today); r := r || jsonb_build_object('bookings_anonymised', n);
  exception when others then perform private.alert('error', 'retention', 'Booking anonymisation failed', jsonb_build_object('sqlstate', sqlstate, 'error', sqlerrm)); r := r || '{"bookings_failed": true}'; end;
  begin o := private.retention_other(p_today); r := r || o;
  exception when others then perform private.alert('error', 'retention', 'Other retention failed', jsonb_build_object('sqlstate', sqlstate, 'error', sqlerrm)); r := r || '{"other_failed": true}'; end;
  return r;
end $$;
revoke all on function private.run_retention(date) from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('retention-anonymise', 'retention-other', 'retention-nightly');
    perform cron.schedule('retention-nightly', '15 3 * * *', 'select private.run_retention()');
  end if;
end $$;
