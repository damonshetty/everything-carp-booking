-- 029: test mode is OFF on any database built from migrations. Only the TEST project turns it on, through the
-- separate test-only seed step test/seed_test_project.sql (never run that on a real database).
-- PROD NOTE: the test-only functions from 003 (test helpers), 027 and 028 (public.test_cleanup_range) must be left out
-- of a production build, or at least stay disabled: they all refuse to work unless test_mode='on', and the guard
-- below makes test_mode='on' impossible unless environment='test'.
insert into private.settings (key, value) values ('test_mode', 'off') on conflict (key) do update set value = 'off';
insert into private.settings (key, value) values ('environment', 'production') on conflict (key) do nothing;

-- Guard: test_mode may only be 'on' when environment is exactly 'test' (checked on every change to either key).
create or replace function private.settings_guard() returns trigger language plpgsql set search_path = '' as $$
begin
  if coalesce((select value from private.settings where key = 'test_mode'), 'off') = 'on'
     and coalesce((select value from private.settings where key = 'environment'), '') <> 'test' then
    raise exception 'test_mode can only be on when environment = ''test''' using errcode = '42501';
  end if;
  return null;
end $$;
drop trigger if exists settings_guard on private.settings;
create constraint trigger settings_guard after insert or update or delete on private.settings
  deferrable initially immediate for each row execute function private.settings_guard();

-- Runtime check for test-only functions (also catches a database where the trigger was bypassed).
create or replace function private.require_test_mode() returns void language plpgsql stable set search_path = '' as $$
begin
  if coalesce((select value from private.settings where key = 'test_mode'), 'off') <> 'on' then raise exception 'test mode is off' using errcode = '42501'; end if;
  if coalesce((select value from private.settings where key = 'environment'), '') <> 'test' then raise exception 'not a test environment' using errcode = '42501'; end if;
end $$;

-- Allowlist of test accounts that test-only clean-up may act for. Empty on a fresh database; filled by the test seed.
create table if not exists private.test_users (user_id uuid primary key, label text not null);

-- Clean-up: only for allowlisted test accounts, only their own rows. Date floor: allowlisted test accounts may clear
-- dates from 30 days ago onwards (Playwright's global setup clears the next 60 days). Everyone else is refused before
-- dates are looked at, so a later date floor would not narrow who can use it; the 30-day floor and ~10-year cap limit the range.
create or replace function public.test_cleanup_range(p_from date, p_to date) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare nb int; nh int; nw int;
begin
  perform private.require_test_mode();
  if auth.uid() is null or not exists (select 1 from private.test_users where user_id = auth.uid()) then
    raise exception 'clean-up is only for test accounts' using errcode = '42501'; end if;
  if p_to <= p_from or p_to - p_from > 3700 or p_from < current_date - 30 then raise exception 'bad range'; end if;
  update bookings set status = 'cancelled' where user_id = auth.uid() and status = 'confirmed' and nights && daterange(p_from, p_to, '[)');
  get diagnostics nb = row_count;
  update holds set status = 'released' where user_id = auth.uid() and status in ('active','converted') and nights && daterange(p_from, p_to, '[)');
  get diagnostics nh = row_count;
  update waitlist set status = 'left' where user_id = auth.uid() and status in ('waiting','notified') and nights && daterange(p_from, p_to, '[)');
  get diagnostics nw = row_count;
  return jsonb_build_object('bookings_cancelled', nb, 'holds_released', nh, 'waitlist_left', nw);
end $$;

revoke all on table private.test_users from public, anon, authenticated;
revoke all on function private.settings_guard() from public, anon, authenticated;
revoke all on function private.require_test_mode() from public, anon, authenticated;
revoke all on function public.test_cleanup_range(date, date) from public, anon;
grant execute on function public.test_cleanup_range(date, date) to authenticated;
