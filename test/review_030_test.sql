-- 030 checks (TEST project): each old test function refuses when test mode is off (and when environment isn't 'test');
-- seed refuses without the five test accounts. Rolled back.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; ADM uuid := '44444444-4444-4444-4444-444444444444'; res text := ''; b bookings;
  as_user text := 'select set_config(''request.jwt.claims'', json_build_object(''sub'',$1,''role'',''authenticated'')::text, true)';
begin
  update private.settings set value = 'off' where key = 'test_mode';
  execute as_user using A;
  begin b := public.test_confirm_booking(gen_random_uuid(), '[]'); res := res || 'FAIL_confirm ';
  exception when insufficient_privilege then res := res || case when sqlerrm = 'test mode is off' then 'confirm_refused ' else 'FAIL_confirm:' || sqlerrm || ' ' end; end;
  begin perform public.test_cleanup_range(current_date, current_date + 10); res := res || 'FAIL_cleanup ';
  exception when insufficient_privilege then res := res || case when sqlerrm = 'test mode is off' then 'cleanup_refused ' else 'FAIL_cleanup:' || sqlerrm || ' ' end; end;
  execute as_user using ADM;
  begin perform public.test_reset_onboarding(); res := res || 'FAIL_reset ';
  exception when insufficient_privilege then res := res || case when sqlerrm = 'test mode is off' then 'reset_refused ' else 'FAIL_reset:' || sqlerrm || ' ' end; end;
  -- on, but environment not 'test' (guard bypassed by disabling the trigger) -> still refused
  alter table private.settings disable trigger settings_guard;
  update private.settings set value = 'on' where key = 'test_mode'; update private.settings set value = 'production' where key = 'environment';
  begin perform public.test_reset_onboarding(); res := res || 'FAIL_env ';
  exception when insufficient_privilege then res := res || 'env_refused '; end;
  alter table private.settings enable trigger settings_guard;
  -- seed refuses when a test account is missing
  update private.settings set value = 'test' where key = 'environment';
  update auth.users set email = 'someone@else.test' where id = A;
  begin
    execute $seedq$do $s$
declare want jsonb := '{"11111111-1111-1111-1111-111111111111":"angler-a@example.com","22222222-2222-2222-2222-222222222222":"angler-b@example.com",
  "33333333-3333-3333-3333-333333333333":"staff-test@example.com","44444444-4444-4444-4444-444444444444":"admin-test@example.com",
  "55555555-5555-5555-5555-555555555555":"owner-new@example.com"}'; n int;
begin
  select count(*) into n from auth.users u join jsonb_each_text(want) w on u.id = w.key::uuid and lower(u.email) = w.value;
  if n <> 5 then raise exception 'refusing to seed: only % of the 5 @example.com test accounts exist (is this the TEST project?)', n; end if;
  if (select value from private.settings where key = 'environment') is distinct from 'test' then
    raise exception 'refusing to seed: environment is % (it must be exactly ''test''; run test/set_environment_test.sql on the TEST project first)', coalesce((select value from private.settings where key = 'environment'), 'missing'); end if;
  update private.settings set value = 'on' where key = 'test_mode';
  insert into private.test_users (user_id, label) values
    ('11111111-1111-1111-1111-111111111111', 'a'), ('22222222-2222-2222-2222-222222222222', 'b'),
    ('33333333-3333-3333-3333-333333333333', 'staff'), ('44444444-4444-4444-4444-444444444444', 'admin'),
    ('55555555-5555-5555-5555-555555555555', 'owner')
  on conflict (user_id) do nothing;
end $s$$seedq$;  -- the real seed block, copied from test/seed_test_project.sql
    res := res || 'FAIL_seed ';
  exception when others then res := res || case when sqlerrm like 'refusing to seed%' then 'seed_refused ' else 'FAIL_seed:' || sqlerrm end; end;
  raise exception 'RESULT: %', res;
end $t$;
