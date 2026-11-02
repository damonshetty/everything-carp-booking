-- TEST PROJECT ONLY (mittdioszvfeaqfilute). Run after migrations. Never run on a real database.
-- Step 1 (by hand, TEST project only): test/set_environment_test.sql. This seed then refuses (changing nothing)
-- unless environment is exactly 'test' (missing is refused), and all five @example.com test accounts exist with their fixed ids.
do $s$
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
end $s$;
