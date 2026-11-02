-- 031 (TEST project only): the test-venue setup functions (venues.is_test, id >= 900000) now also need
-- private.require_test_mode() (test_mode on AND environment = 'test'):
--   public.claim_test_venue      (018/020: claim a TEST venue)
--   public.admin_save_draft      (020: admin drafts, TEST venues only)
--   public.onb_stripe_stub       (018: fake payout account, charges disabled)
--   public.onb_finish            (020: online/bookable finish only; finishing in diary mode is unchanged)
-- NOT changed (real staff actions, kept working; their is_test limits are in the launch checklist):
--   staff_check_in / mark_paid / undo (007/008), the venues_directory_not_bookable constraint, the 020 payout fixture rows.
-- PROD NOTE (extends 029/030): keep these test-only things out of a production build, or disabled:
--   003/004 test_confirm_booking, 018 test_reset_onboarding, 027-029 test_cleanup_range, 018/020 claim_test_venue,
--   018 onb_stripe_stub, 020 admin_save_draft (TEST-only path), the TEST venues themselves (id >= 900000 / is_test)
--   and their fixtures (020 'acct_TEST_FIXTURE_*' payout rows, test swims/prices), and private.test_users.
CREATE OR REPLACE FUNCTION public.claim_test_venue(p_venue bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v venues; c venue_claims;
begin
  perform private.require_test_mode();
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into v from venues where id = p_venue for update;
  if not found or not v.is_test then raise exception 'only TEST venues can be claimed in this build' using errcode = '42501'; end if;
  if v.claimed_by is not null and v.claimed_by <> auth.uid() then return jsonb_build_object('ok', false, 'reason', 'already_claimed'); end if;
  if v.claimed_by = auth.uid() then return jsonb_build_object('ok', true, 'status', 'approved'); end if;
  select * into c from venue_claims where venue_id = p_venue and user_id = auth.uid() and status = 'pending';
  if not found then insert into venue_claims (venue_id, user_id) values (p_venue, auth.uid()) returning * into c; perform private.claim_log(c.id, p_venue, 'claimed'); end if;
  return jsonb_build_object('ok', true, 'status', 'pending', 'claim_id', c.id);  -- no staff row, no claimed_by, nothing public changes
end $function$;

CREATE OR REPLACE FUNCTION public.admin_save_draft(p_venue bigint, p_payload jsonb, p_source_url text, p_checked_at date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare i uuid;
begin
  perform private.require_test_mode();  -- drafts are TEST venues only in this build
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  if not (select is_test from venues where id = p_venue) then raise exception 'TEST venues only' using errcode = '42501'; end if;
  if coalesce(p_source_url, '') !~* '^https?://[^ ]+\.[^ ]+' then raise exception 'source_url (the venue''s own website or social page) is required' using errcode = '22023'; end if;
  if p_checked_at is null or p_checked_at > current_date then raise exception 'checked_at is required and cannot be in the future' using errcode = '22023'; end if;
  update venue_drafts set payload = p_payload, source_url = p_source_url, checked_at = p_checked_at, created_by = auth.uid(), created_at = now()
   where venue_id = p_venue and status = 'draft' returning id into i;
  if i is null then insert into venue_drafts (venue_id, created_by, payload, source_url, checked_at) values (p_venue, auth.uid(), p_payload, p_source_url, p_checked_at) returning id into i; end if;
  return i;
end $function$;

CREATE OR REPLACE FUNCTION public.onb_finish(p_venue bigint, p_online boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d jsonb; miss text[];
begin perform private.onb_need_staff(p_venue);
  if p_online then perform private.require_test_mode(); end if;  -- online = TEST venues only; diary mode unaffected
  select coalesce(onboarding->'done','[]') into d from venues where id = p_venue;
  select array_agg(x) into miss from unnest(array['claim','lakes','prices','policy'] || case when p_online then array['stripe'] else '{}'::text[] end) x where not d ? x;
  if miss is not null then return jsonb_build_object('ok', false, 'reason', 'missing', 'missing', to_jsonb(miss)); end if;
  if p_online and not private.venue_ready(p_venue) then return jsonb_build_object('ok', false, 'reason', 'payments_not_enabled'); end if;
  update venues set bookable = p_online and is_test, diary_mode = not p_online,
    onboarding = onboarding || jsonb_build_object('finished_at', now(), 'mode', case when p_online then 'online' else 'diary' end) where id = p_venue;
  return jsonb_build_object('ok', true);
end $function$;

create or replace function public.onb_stripe_stub(p_venue bigint) returns jsonb language plpgsql security definer set search_path = 'public' as $$
begin perform private.require_test_mode(); perform private.onb_need_staff(p_venue);
  insert into venue_payouts (venue_id, stripe_account_id, charges_enabled) values (p_venue, 'acct_TEST_STUB_' || p_venue, false)
    on conflict (venue_id) do update set stripe_account_id = excluded.stripe_account_id, charges_enabled = false;
  update venues set onboarding = private.onb_mark(onboarding, 'stripe') where id = p_venue;
  return jsonb_build_object('ok', true, 'stub', true, 'account', 'acct_TEST_STUB_' || p_venue);
end $$;

-- N2: a missing environment row already means "not test" (the guard and require_test_mode treat anything but 'test' as
-- not test), so drop the 'production' placeholder 029 inserted. The test seed then only runs where environment is
-- missing or already 'test'; a database explicitly marked anything else is refused.
delete from private.settings where key = 'environment' and value = 'production'
  and coalesce((select value from private.settings where key = 'test_mode'), 'off') <> 'on';

revoke all on function public.claim_test_venue(bigint) from public, anon;
grant execute on function public.claim_test_venue(bigint) to authenticated;
revoke all on function public.admin_save_draft(bigint, jsonb, text, date) from public, anon;
grant execute on function public.admin_save_draft(bigint, jsonb, text, date) to authenticated;
revoke all on function public.onb_stripe_stub(bigint) from public, anon;
grant execute on function public.onb_stripe_stub(bigint) to authenticated;
revoke all on function public.onb_finish(bigint, boolean) from public, anon;
grant execute on function public.onb_finish(bigint, boolean) to authenticated;
