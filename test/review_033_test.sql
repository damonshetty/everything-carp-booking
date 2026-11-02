-- 033 checks (TEST project), rolled back: price-list RLS, preview tokens (test venues only, expiry, bad token), diary clean-up.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; ADM uuid := '44444444-4444-4444-4444-444444444444'; ST uuid := '33333333-3333-3333-3333-333333333333';
  res text := ''; tok text; j jsonb; nonTest bigint; sw uuid; r jsonb; ar date := current_date + 3000;
  as_user text := 'select set_config(''request.jwt.claims'', json_build_object(''sub'',$1,''role'',''authenticated'')::text, true)';
begin
  -- angler A (not staff) cannot send a price list for 900001
  execute as_user using A; perform set_config('role', 'authenticated', true);
  begin insert into venue_price_lists (venue_id, pasted) values (900001, 'x'); res := res || 'FAIL_angler_insert ';
  exception when insufficient_privilege or check_violation then res := res || 'angler_insert_refused '; end;
  -- staff of 900001 can, and A cannot read it
  execute as_user using ST; insert into venue_price_lists (venue_id, pasted) values (900001, 'TEST prices'); res := res || 'staff_insert_ok ';
  execute as_user using A; res := res || 'angler_reads=' || (select count(*) from venue_price_lists) || ' ';
  -- preview: anon with a bad token gets ok=false; admin can make one for a TEST venue, not for a real venue
  perform set_config('role', 'anon', true); res := res || 'bad_token=' || (public.venue_preview('nope')->>'ok') || ' ';
  perform set_config('role', 'authenticated', true); execute as_user using A;
  begin perform public.admin_make_preview(900010); res := res || 'FAIL_angler_preview '; exception when insufficient_privilege then res := res || 'angler_preview_refused '; end;
  execute as_user using ADM; tok := public.admin_make_preview(900010);
  begin select id into nonTest from venues where not is_test limit 1; perform public.admin_make_preview(nonTest); res := res || 'FAIL_real_venue_preview '; exception when insufficient_privilege then res := res || 'real_venue_refused '; end;
  perform set_config('role', 'anon', true); j := public.venue_preview(tok); res := res || 'anon_preview=' || (j->>'ok') || ' ';
  perform set_config('role', 'postgres', true); update private.venue_preview_tokens set expires_at = now() - interval '1 minute' where token = tok;
  perform set_config('role', 'anon', true); res := res || 'expired=' || (public.venue_preview(tok)->>'ok') || ' ';
  perform set_config('role', 'postgres', true);
  -- diary booking entered by staff in a far-future range is cleaned up by that staff member's test clean-up
  select id into sw from swims where venue_id = 900001 order by name limit 1;
  execute as_user using ST; perform set_config('role', 'authenticated', true);
  r := public.diary_add_booking(sw, ar, ar + 1, 'Diary Test', 'phone', 0);
  r := public.test_cleanup_range(ar - 1, ar + 5); res := res || 'diary_cancelled=' || (r->>'diary_cancelled') || ' ';
  perform set_config('role', 'postgres', true);
  res := res || 'stray_2100=' || (select count(*) from bookings where status = 'confirmed' and lower(nights) >= date '2100-01-01' and venue_id in (select id from venues where is_test)) || ' ';
  raise exception 'RESULT: %', res;
end $t$;
