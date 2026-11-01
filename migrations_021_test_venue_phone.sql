-- 021: give the TEST onboarding venue a fake published phone (Ofcom drama range 01632 960xxx, never a real line) so the claim-code stub can run in the UI test. TEST only.
update public.venues set phone_display = '01632 960010' where id = 900010 and is_test;
