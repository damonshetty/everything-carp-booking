-- 029 checks (TEST project): test_mode guard, clean-up allowlist, date range. Rolled back.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; X uuid := gen_random_uuid(); res text := ''; r jsonb;
  as_user text := 'select set_config(''request.jwt.claims'', json_build_object(''sub'',$1,''role'',''authenticated'')::text, true)';
begin
  -- guard: env away from 'test' while test_mode on -> refused
  begin update private.settings set value = 'production' where key = 'environment'; res := res || 'FAIL_guard_env ';
  exception when insufficient_privilege then res := res || 'guard_env_refused '; end;
  -- guard: test_mode on with env production -> refused
  begin update private.settings set value = 'off' where key = 'test_mode'; update private.settings set value = 'production' where key = 'environment';
        update private.settings set value = 'on' where key = 'test_mode'; res := res || 'FAIL_guard_on ';
  exception when insufficient_privilege then res := res || 'guard_on_refused '; end;
  -- fresh-db state: off + production -> cleanup refused
  update private.settings set value = 'off' where key = 'test_mode'; update private.settings set value = 'production' where key = 'environment';
  execute as_user using A;
  begin r := public.test_cleanup_range(current_date, current_date + 60); res := res || 'FAIL_off ';
  exception when insufficient_privilege then res := res || 'off_refused '; end;
  update private.settings set value = 'test' where key = 'environment'; update private.settings set value = 'on' where key = 'test_mode';
  -- allowlisted: near dates allowed
  r := public.test_cleanup_range(current_date, current_date + 60); res := res || 'allowlisted_ok=' || (r ? 'bookings_cancelled') || ' ';
  begin r := public.test_cleanup_range(current_date - 400, current_date); res := res || 'FAIL_floor ';
  exception when others then res := res || 'old_range_refused '; end;
  -- someone not on the allowlist
  execute as_user using X;
  begin r := public.test_cleanup_range(current_date, current_date + 60); res := res || 'FAIL_not_allowlisted ';
  exception when insufficient_privilege then res := res || 'not_allowlisted_refused '; end;
  raise exception 'RESULT: %', res;
end $t$;
