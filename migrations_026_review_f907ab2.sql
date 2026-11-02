-- 026 (TEST project only): review f907ab2. Nothing here sends any message.
-- S1: last successful run per retention job; admins see a stale (>36h) error computed on read. Timeouts/cancels caught explicitly where possible.
-- S2: settings validated before the steps run, so their warnings survive a failing step. S3: warnings de-duplicated once per day per key.
create table if not exists private.retention_runs (
  job text primary key, last_ok_at timestamptz, last_error_at timestamptz, last_error text);
insert into private.retention_runs (job) values ('bookings'), ('other') on conflict do nothing;

-- S3: a warning with the same source, message and key is stored once per London day.
create or replace function private.alert(p_level text, p_source text, p_message text, p_detail jsonb default '{}') returns void
language plpgsql security definer set search_path = 'public' as $$
begin
  if p_level = 'warning' and exists (select 1 from ops_alerts where level = 'warning' and source = p_source and message = p_message
       and detail->>'key' is not distinct from p_detail->>'key' and (at at time zone 'Europe/London')::date = (now() at time zone 'Europe/London')::date) then return; end if;
  insert into ops_alerts (level, source, message, detail) values (p_level, p_source, p_message, p_detail);
end $$;
revoke all on function private.alert(text,text,text,jsonb) from public, anon, authenticated;

create or replace function private.retention_fail(p_job text, p_msg text, p_state text, p_err text) returns void language plpgsql security definer set search_path = 'public' as $$
begin
  perform private.alert('error', 'retention', p_msg, jsonb_build_object('job', p_job, 'sqlstate', p_state, 'error', p_err));
  update private.retention_runs set last_error_at = now(), last_error = p_err where job = p_job;
end $$;
revoke all on function private.retention_fail(text,text,text,text) from public, anon, authenticated;

create or replace function private.run_retention(p_today date default current_date) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare r jsonb := '{}'; n int; o jsonb; k text;
begin
  -- S2: validate every period first (outside the step blocks), so warnings are kept even if a step fails.
  foreach k in array array['retention_months_bookings','retention_months_outbox','retention_months_waitlist','retention_months_holds','retention_months_claims'] loop
    perform private.setting_months(k);
  end loop;
  perform set_config('lock_timeout', '30s', true);  -- a stuck lock becomes a caught error, not a hang
  begin n := private.anonymise_old_bookings(p_today); r := r || jsonb_build_object('bookings_anonymised', n);
    update private.retention_runs set last_ok_at = now() where job = 'bookings';
  exception
    when query_canceled then perform private.retention_fail('bookings', 'Booking anonymisation timed out or was cancelled', sqlstate, sqlerrm); r := r || '{"bookings_failed": true}';
    when assert_failure then perform private.retention_fail('bookings', 'Booking anonymisation failed', sqlstate, sqlerrm); r := r || '{"bookings_failed": true}';
    when others then perform private.retention_fail('bookings', 'Booking anonymisation failed', sqlstate, sqlerrm); r := r || '{"bookings_failed": true}';
  end;
  begin o := private.retention_other(p_today); r := r || o;
    update private.retention_runs set last_ok_at = now() where job = 'other';
  exception
    when query_canceled then perform private.retention_fail('other', 'Other retention timed out or was cancelled', sqlstate, sqlerrm); r := r || '{"other_failed": true}';
    when assert_failure then perform private.retention_fail('other', 'Other retention failed', sqlstate, sqlerrm); r := r || '{"other_failed": true}';
    when others then perform private.retention_fail('other', 'Other retention failed', sqlstate, sqlerrm); r := r || '{"other_failed": true}';
  end;
  return r;
end $$;
revoke all on function private.run_retention(date) from public, anon, authenticated;

-- Admin-only status, stale computed on read (covers a run killed outright, which can't record its own alert).
create or replace function public.retention_status() returns table (job text, last_ok_at timestamptz, last_error_at timestamptz, last_error text, stale boolean)
language plpgsql stable security definer set search_path = 'public' as $$
begin
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  return query select r.job, r.last_ok_at, r.last_error_at, r.last_error, (r.last_ok_at is null or r.last_ok_at < now() - interval '36 hours')
    from private.retention_runs r order by r.job;
end $$;
revoke all on function public.retention_status() from public, anon;
grant execute on function public.retention_status() to authenticated;
