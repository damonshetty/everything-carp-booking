-- 025 checks (TEST project): safe default (exempt off / missing = off), period validation, failure alerts, admin-only alerts. Rolled back.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; ADM uuid := '44444444-4444-4444-4444-444444444444';
  res text := ''; r jsonb; n int; h uuid; bA uuid; v text; sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  as_user text := 'select set_config(''request.jwt.claims'', json_build_object(''sub'',$1,''role'',''authenticated'')::text, true)';
begin
  set constraints holds_waitlist, holds_waitlist_delete immediate;
  res := res || 'default_exempt=' || (select value from private.settings where key = 'retention_exempt_opted_in') || ' ';
  foreach v in array array['abc', '0', '-1', '999', '12m', '', '6', '24', '1'] loop
    update private.settings set value = v where key = 'retention_months_bookings';
    res := res || '[' || v || ']=' || private.setting_months('retention_months_bookings') || ' ';
  end loop;
  res := res || 'warnings=' || (select count(*) from ops_alerts where level = 'warning' and at = now()) || ' ';
  update private.settings set value = '12' where key = 'retention_months_bookings';
  -- missing exempt row = off: opted-in A's old booking is cleared
  delete from private.settings where key = 'retention_exempt_opted_in';
  insert into marketing_consent (user_id, channel, opted_in, wording_version, source, consented_at) values (A, 'email', true, 'mk-v2', 'web', now())
    on conflict (user_id, channel) do update set opted_in = true;
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(current_date - 760, current_date - 759, '[)'), 'angler', 'converted', A) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, user_id, nights, total_pence, customer_name) values (h, sw, 900001, A, daterange(current_date - 760, current_date - 759, '[)'), 3000, 'Opted In Angler') returning id into bA;
  r := private.run_retention(); res := res || 'missing_exempt_A=' || coalesce((select customer_name from bookings where id = bA), 'NULL') || ' ';
  -- forced failure: a trigger makes booking updates fail; the other step still runs and an error alert is recorded
  update bookings set anonymised_at = null, customer_name = 'Again' where id = bA;
  create function pg_temp.boom() returns trigger language plpgsql as $f$ begin raise exception 'forced test failure'; end $f$;
  create trigger t_boom before update on bookings for each row execute function pg_temp.boom();
  r := private.run_retention(); res := res || 'run=' || (r ? 'bookings_failed')::text || '/' || (r ? 'outbox_deleted')::text || ' ';
  res := res || 'error_alert=' || exists (select 1 from ops_alerts where level = 'error' and message = 'Booking anonymisation failed' and detail->>'error' like '%forced test failure%') || ' ';
  drop trigger t_boom on bookings;
  perform set_config('role','authenticated',true);
  execute as_user using A; res := res || 'angler_sees_alerts=' || (select count(*) from ops_alerts) || ' ';
  execute as_user using ADM; res := res || 'admin_sees_alerts=' || ((select count(*) from ops_alerts) > 0) || ' ';
  perform set_config('role','postgres',true);
  res := res || 'cron=' || (select string_agg(jobname, ',') from cron.job where jobname like 'retention%') || ' ';
  raise exception 'RESULT: %', res;
end $t$;
