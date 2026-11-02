-- 031 checks (TEST project): test-venue setup functions refuse when test mode is off; diary finish isn't blocked by it;
-- seed refuses when environment is set to anything but 'test'. Rolled back.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; S uuid := '33333333-3333-3333-3333-333333333333'; ADM uuid := '44444444-4444-4444-4444-444444444444';
  res text := '';
  as_user text := 'select set_config(''request.jwt.claims'', json_build_object(''sub'',$1,''role'',''authenticated'')::text, true)';
begin
  update private.settings set value = 'off' where key = 'test_mode';
  execute as_user using A;
  begin perform public.claim_test_venue(900001); res := res || 'FAIL_claim ';
  exception when others then res := res || case when sqlerrm = 'test mode is off' then 'claim_refused ' else 'FAIL_claim:' || sqlerrm || ' ' end; end;
  execute as_user using ADM;
  begin perform public.admin_save_draft(900001, '{}', 'https://example.com/x', current_date); res := res || 'FAIL_draft ';
  exception when others then res := res || case when sqlerrm = 'test mode is off' then 'draft_refused ' else 'FAIL_draft:' || sqlerrm || ' ' end; end;
  execute as_user using S;
  begin perform public.onb_stripe_stub(900001); res := res || 'FAIL_stub ';
  exception when others then res := res || case when sqlerrm = 'test mode is off' then 'stub_refused ' else 'FAIL_stub:' || sqlerrm || ' ' end; end;
  begin perform public.onb_finish(900001, true); res := res || 'FAIL_finish_online ';
  exception when others then res := res || case when sqlerrm = 'test mode is off' then 'finish_online_refused ' else 'FAIL_finish:' || sqlerrm || ' ' end; end;
  begin perform public.onb_finish(900001, false); res := res || 'diary_finish_not_test_gated ';
  exception when others then res := res || case when sqlerrm = 'test mode is off' then 'FAIL_diary_gated ' else 'diary_finish_not_test_gated ' end; end;
  -- seed refuses on a database whose environment is set to something other than 'test'
  perform set_config('request.jwt.claims', '', true);
  update private.settings set value = 'production' where key = 'environment';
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
end $s$$seedq$;
    res := res || 'FAIL_seed_env ';
  exception when others then res := res || case when sqlerrm like 'refusing to seed: environment%' then 'seed_env_refused ' else 'FAIL_seed:' || sqlerrm end; end;
  delete from private.settings where key = 'environment';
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
end $s$$seedq$;
    res := res || 'FAIL_seed_missing ';
  exception when others then res := res || case when sqlerrm like 'refusing to seed: environment is missing%' then 'seed_missing_refused ' else 'FAIL_seed_missing:' || sqlerrm end; end;
  raise exception 'RESULT: %', res;
end $t$;
