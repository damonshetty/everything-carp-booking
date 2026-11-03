-- 044 (TEST project only): reviewer S3 on 291e3fc. run_retention validates retention_months_feedback up front too (cancel re-raise kept).
create or replace function private.run_retention(p_today date default current_date) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare r jsonb := '{}'; n int; o jsonb; k text;
begin
  -- S2: validate every period first (outside the step blocks), so warnings are kept even if a step fails.
  foreach k in array array['retention_months_bookings','retention_months_outbox','retention_months_waitlist','retention_months_holds','retention_months_claims','retention_months_feedback'] loop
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
