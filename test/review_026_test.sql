-- 026 checks (TEST project): last-ok per job, stale on read, timeout caught, warnings survive a failing step, warning dedupe. Rolled back.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; ADM uuid := '44444444-4444-4444-4444-444444444444';
  res text := ''; r jsonb; n int; h uuid; sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  as_user text := 'select set_config(''request.jwt.claims'', json_build_object(''sub'',$1,''role'',''authenticated'')::text, true)';
begin
  delete from ops_alerts;
  -- S3 dedupe: same bad key twice today -> one warning; another key -> its own warning
  update private.settings set value = 'abc' where key = 'retention_months_outbox';
  perform private.setting_months('retention_months_outbox'); perform private.setting_months('retention_months_outbox');
  res := res || 'dedupe_same_key=' || (select count(*) from ops_alerts where detail->>'key' = 'retention_months_outbox') || ' ';
  update private.settings set value = '0' where key = 'retention_months_holds'; perform private.setting_months('retention_months_holds');
  res := res || 'other_key=' || (select count(*) from ops_alerts where level = 'warning') || ' ';
  update private.settings set value = '12' where key = 'retention_months_holds';
  delete from ops_alerts;
  set constraints holds_waitlist, holds_waitlist_delete immediate;
  -- eligible rows so both steps have work: an old online booking (its auto outbox row is old too)
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(current_date - 770, current_date - 769, '[)'), 'angler', 'converted', A) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, user_id, nights, total_pence, customer_name) values (h, sw, 900001, A, daterange(current_date - 770, current_date - 769, '[)'), 3000, 'Old Angler');
  -- S2: bad setting + both steps failing -> warning still recorded
  create function pg_temp.boom() returns trigger language plpgsql as $f$ begin raise exception 'forced test failure'; end $f$;
  create trigger t_boom before update or delete on bookings for each row execute function pg_temp.boom();
  create trigger t_boom2 before delete on message_outbox for each row execute function pg_temp.boom();
  update private.retention_runs set last_ok_at = now() - interval '2 days';
  r := private.run_retention(); res := res || 'both_failed=' || (r ? 'bookings_failed' and r ? 'other_failed') || ' ';
  res := res || 'warning_survived=' || exists (select 1 from ops_alerts where level = 'warning' and detail->>'key' = 'retention_months_outbox') || ' ';
  res := res || 'errors=' || (select count(*) from ops_alerts where level = 'error') || ' ';
  res := res || 'last_ok_not_moved=' || (select bool_and(last_ok_at < now() - interval '1 day') from private.retention_runs) || ' ';
  drop trigger t_boom on bookings; drop trigger t_boom2 on message_outbox;
  -- S1 (027): a cancel/timeout (57014) in step 1 is re-raised: the run stops and step 2 never runs (sequence bumps are not rolled back)
  create temp sequence s2_ran;
  create function pg_temp.cancel() returns trigger language plpgsql as $f$ begin raise exception 'canceling statement due to statement timeout' using errcode = '57014'; end $f$;
  create function pg_temp.mark() returns trigger language plpgsql as $f$ begin perform nextval('s2_ran'); return old; end $f$;
  create trigger t_cancel before update on bookings for each row execute function pg_temp.cancel();
  create trigger t_mark before delete on message_outbox for each row execute function pg_temp.mark();
  begin r := private.run_retention(); res := res || 'FAIL_not_reraised ';
  exception when query_canceled then res := res || 'cancel_reraised '; end;
  res := res || 'step2_ran=' || ((select last_value from s2_ran) > 1 or (select is_called from s2_ran)) || ' ';
  drop trigger t_cancel on bookings; drop trigger t_mark on message_outbox;
  r := private.run_retention();
  -- stale computed on read
  perform set_config('role','authenticated',true); execute as_user using ADM;
  res := res || 'fresh_stale=' || (select bool_or(stale) from retention_status()) || ' ';
  perform set_config('role','postgres',true); update private.retention_runs set last_ok_at = now() - interval '37 hours' where job = 'other';
  perform set_config('role','authenticated',true); execute as_user using ADM;
  res := res || 'old37h=' || (select stale from retention_status() where job = 'other') || ' ';
  perform set_config('role','postgres',true); update private.retention_runs set last_ok_at = null where job = 'other';
  perform set_config('role','authenticated',true); execute as_user using ADM;
  res := res || 'never=' || (select stale from retention_status() where job = 'other') || ' ';
  perform set_config('role','postgres',true); delete from private.retention_runs where job = 'other';
  perform set_config('role','authenticated',true); execute as_user using ADM;
  res := res || 'missing_record_stale=' || (select stale from retention_status() where job = 'other') || ' ';
  execute as_user using A; begin perform * from retention_status(); res := res || 'FAIL_angler '; exception when insufficient_privilege then res := res || 'angler_refused '; end;
  raise exception 'RESULT: %', res;
end $t$;
