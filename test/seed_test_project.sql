-- TEST PROJECT ONLY (mittdioszvfeaqfilute). Run after migrations. Never run on a real database.
insert into private.settings (key, value) values ('environment', 'test') on conflict (key) do update set value = 'test';
update private.settings set value = 'on' where key = 'test_mode';
insert into private.test_users (user_id, label) values
  ('11111111-1111-1111-1111-111111111111', 'a'), ('22222222-2222-2222-2222-222222222222', 'b'),
  ('33333333-3333-3333-3333-333333333333', 'staff'), ('44444444-4444-4444-4444-444444444444', 'admin'),
  ('55555555-5555-5555-5555-555555555555', 'owner')
on conflict (user_id) do nothing;
