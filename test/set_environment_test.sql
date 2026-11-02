-- TEST PROJECT ONLY (mittdioszvfeaqfilute): mark this database as the test environment, by hand, before the seed.
-- Never run on any other project. Every non-test project must have environment = 'production' (see notes/LAUNCH-CHECKLIST.md).
insert into private.settings (key, value) values ('environment', 'test') on conflict (key) do update set value = 'test';
