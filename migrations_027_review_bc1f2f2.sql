-- 027 (TEST project only): review bc1f2f2. Nothing here sends any message.
-- S1: a cancel/timeout is re-raised so the run stops and step 2 never runs. Any alert written in the same transaction
--     would be rolled back with it, and dblink/autonomous writes aren't installed here, so the admin page's
--     36-hour "no successful run" check is what reports a cancelled or timed-out run.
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
    when query_canceled then raise;  -- S1: a cancel/timeout stops the whole run (step 2 must not run); the 36h stale check reports it
    when assert_failure then perform private.retention_fail('bookings', 'Booking anonymisation failed', sqlstate, sqlerrm); r := r || '{"bookings_failed": true}';
    when others then perform private.retention_fail('bookings', 'Booking anonymisation failed', sqlstate, sqlerrm); r := r || '{"bookings_failed": true}';
  end;
  begin o := private.retention_other(p_today); r := r || o;
    update private.retention_runs set last_ok_at = now() where job = 'other';
  exception
    when query_canceled then raise;
    when assert_failure then perform private.retention_fail('other', 'Other retention failed', sqlstate, sqlerrm); r := r || '{"other_failed": true}';
    when others then perform private.retention_fail('other', 'Other retention failed', sqlstate, sqlerrm); r := r || '{"other_failed": true}';
  end;
  return r;
end $$;
revoke all on function private.run_retention(date) from public, anon, authenticated;

-- S2: a job with no record at all counts as stale.
create or replace function public.retention_status() returns table (job text, last_ok_at timestamptz, last_error_at timestamptz, last_error text, stale boolean)
language plpgsql stable security definer set search_path = 'public' as $$
begin
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  return query select j.job, r.last_ok_at, r.last_error_at, r.last_error, (r.last_ok_at is null or r.last_ok_at < now() - interval '36 hours')
    from unnest(array['bookings','other']) as j(job) left join private.retention_runs r on r.job = j.job order by j.job;
end $$;
revoke all on function public.retention_status() from public, anon;
grant execute on function public.retention_status() to authenticated;

-- Test-only clean-up for Playwright: cancels the caller's own bookings and releases their holds in a date range. Test mode only.
create or replace function public.test_cleanup_range(p_from date, p_to date) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare nb int; nh int;
begin
  if coalesce((select value from private.settings where key='test_mode'),'off') <> 'on' then raise exception 'test mode is off' using errcode='42501'; end if;
  if auth.uid() is null then raise exception 'sign in first' using errcode='42501'; end if;
  if p_from < current_date + 365 then raise exception 'test ranges are far-future only'; end if;
  update bookings set status = 'cancelled' where user_id = auth.uid() and status = 'confirmed' and nights && daterange(p_from, p_to, '[)');
  get diagnostics nb = row_count;
  update holds set status = 'released' where user_id = auth.uid() and status in ('active','converted') and nights && daterange(p_from, p_to, '[)');
  get diagnostics nh = row_count;
  update waitlist set status = 'left' where user_id = auth.uid() and status in ('waiting','notified') and nights && daterange(p_from, p_to, '[)');
  return jsonb_build_object('bookings_cancelled', nb, 'holds_released', nh);
end $$;
revoke all on function public.test_cleanup_range(date,date) from public, anon;
grant execute on function public.test_cleanup_range(date,date) to authenticated;
