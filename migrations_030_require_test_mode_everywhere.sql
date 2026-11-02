-- 030 (TEST project only): every older test-only function now calls private.require_test_mode() first
-- (test_mode = 'on' AND environment = 'test'), not just its own test_mode check.
--   public.test_confirm_booking (003/004: confirms a booking WITHOUT taking payment)
--   public.test_reset_onboarding (018: deletes the onboarding test venue's data)
-- 029/028's public.test_cleanup_range already does. public.cancel_booking is a real function, not test-only, and is unchanged.
-- PROD NOTE (kept from 029): leave all test-only functions (003, 004's test_confirm_booking, 018's test_reset_onboarding,
-- 027/028/029's test_cleanup_range) out of a production build, or keep them disabled. With test_mode off they all refuse.
CREATE OR REPLACE FUNCTION public.test_confirm_booking(p_hold_id uuid, p_party jsonb DEFAULT '[]'::jsonb)
 RETURNS bookings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare h holds; x holds; n int; pn int; pj int; pg int; anglers int; juniors int; guests int; total int; dep int; b bookings; first bookings; excl boolean;
begin
  perform private.require_test_mode();  -- test_mode on AND environment = 'test'
  select * into h from holds where id = p_hold_id;
  if not found or h.user_id is distinct from (select auth.uid()) then raise exception 'not your hold' using errcode='42501'; end if;
  if h.status <> 'active' or h.expires_at < now() then raise exception 'hold expired' using errcode='P0001'; end if;
  if jsonb_typeof(p_party) <> 'array' or jsonb_array_length(p_party) > 12 then raise exception 'bad party'; end if;
  n := upper(h.nights) - lower(h.nights);
  select coalesce(min(amount_pence) filter (where kind='night'),0), coalesce(min(amount_pence) filter (where kind='junior'),0), coalesce(min(amount_pence) filter (where kind='guest'),0)
    into pn, pj, pg from prices where venue_id=h.venue_id and swim_id is null;
  anglers := 1 + (select count(*) from jsonb_array_elements(p_party) e where e->>'type'='angler');
  juniors := (select count(*) from jsonb_array_elements(p_party) e where e->>'type'='junior');
  guests := (select count(*) from jsonb_array_elements(p_party) e where e->>'type'='guest');
  excl := h.group_id is not null;
  for x in select * from holds where (id = h.id) or (excl and group_id = h.group_id) order by id loop
    total := n * (pn * case when excl then 1 else anglers end + case when excl then 0 else pj*juniors + pg*guests end);
    if excl and first.id is null then total := total + n*(pj*juniors + pg*guests) + n*pn*greatest(anglers-1,0); end if;
    dep := ceil(total * coalesce((select deposit_percent from venues where id=h.venue_id),100) / 100.0);
    b := private.confirm_booking(x.id, total, dep, 'TEST_NO_PAYMENT_'||x.id, anglers::smallint, guests::smallint);
    update bookings set party = case when first.id is null then p_party else '[]' end, group_id = x.group_id, is_exclusive = excl where id = b.id returning * into b;
    if first.id is null then first := b; end if;
  end loop;
  return first;
end $function$;

CREATE OR REPLACE FUNCTION public.test_reset_onboarding()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform private.require_test_mode();
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  delete from bookings where venue_id = 900010; delete from holds where venue_id = 900010; delete from prices where venue_id = 900010;
  delete from swims where venue_id = 900010; delete from lakes where venue_id = 900010; delete from venue_drafts where venue_id = 900010;
  delete from venue_payouts where venue_id = 900010; delete from venue_staff where venue_id = 900010; delete from venue_claims where venue_id = 900010;
  update venues set onboarding = '{}', bookable = false, diary_mode = false, claimed_by = null, deposit_percent = null, cancel_free_days = 7, cancel_after = 'deposit_kept' where id = 900010;
end $function$;

revoke all on function public.test_confirm_booking(uuid, jsonb) from public, anon;
grant execute on function public.test_confirm_booking(uuid, jsonb) to authenticated;
revoke all on function public.test_reset_onboarding() from public, anon;
grant execute on function public.test_reset_onboarding() to authenticated;
