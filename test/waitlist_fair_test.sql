-- (now() is fixed inside one transaction, so the freed_at reset is shown as cleared-on-withdraw then set again on re-offer.)
-- Fair waitlist test on the TEST project. One DO block, always rolled back by the final exception carrying the results.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; B uuid := '22222222-2222-2222-2222-222222222222'; C uuid := '33333333-3333-3333-3333-333333333333';
  sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002'; d1 date := current_date + 401; d2 date := current_date + 403;
  ha holds; wb waitlist; wc waitlist; r jsonb; res text := ''; blk uuid; vid bigint;
  procedure_as text;
begin
  set constraints holds_waitlist, holds_waitlist_delete immediate;  -- fire the deferred offer trigger inside this test transaction
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub',A,'role','authenticated')::text, true); ha := public.create_hold(sw, d1, d2, 10);
  perform set_config('request.jwt.claims', json_build_object('sub',B,'role','authenticated')::text, true); wb := public.join_waitlist(sw, d1, d2);
  perform set_config('request.jwt.claims', json_build_object('sub',C,'role','authenticated')::text, true); wc := public.join_waitlist(sw, d1, d2);
  -- one transaction => equal now(); make join order explicit (B joined first)
  perform set_config('role','postgres',true); update waitlist set created_at = now() - interval '1 minute' where id = wb.id; perform set_config('role','authenticated',true);
  res := res || 'C_pos=' || coalesce((select queue_pos from public.my_waitlist() where id = wc.id)::text,'NULL') || ' ';
  perform set_config('role','postgres',true); update holds set status = 'released' where id = ha.id;
  res := res || 'after_release B=' || coalesce((select status from waitlist where id = wb.id)::text,'NULL') || ' C=' || coalesce((select status from waitlist where id = wc.id)::text,'NULL')
         || ' window_min=' || coalesce((select round(extract(epoch from offer_expires_at - now())/60) from waitlist where id = wb.id)::text,'NULL') || ' ';
  res := res || 'B_offer_hold=' || coalesce((select h.kind||'/'||h.status from holds h join waitlist w on w.offer_hold_id = h.id where w.id = wb.id)::text,'NULL')
         || ' map=' || coalesce((select state from swim_availability where hold_id = (select offer_hold_id from waitlist where id = wb.id))::text,'NULL') || ' ';
  -- another angler (A) is refused during B's window: through the app RPC and even by a raw insert
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',A,'role','authenticated')::text, true);
  begin perform public.create_hold(sw, d1, d2, 10); res := res || 'FAIL_A_held '; exception when exclusion_violation then res := res || 'A_refused '; end;
  perform set_config('role','postgres',true);
  begin insert into holds (swim_id, venue_id, nights, kind, user_id, status, expires_at) select sw, venue_id, daterange(d1, d2, '[)'), 'angler', A, 'active', now() + interval '10 minutes' from swims where id = sw;
        res := res || 'FAIL_raw_insert '; exception when exclusion_violation then res := res || 'raw_refused '; end;
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',C,'role','authenticated')::text, true);
  perform set_config('role','authenticated',true); r := public.claim_waitlist(wc.id); res := res || 'C_early=' || coalesce(r->>'reason','NULL') || ' ';
  -- B's 30 min passes without a claim: turn passes to C
  perform set_config('role','postgres',true); update waitlist set offer_expires_at = now() - interval '1 minute' where id = wb.id; perform private.waitlist_advance(sw);
  res := res || 'after_expiry B=' || coalesce((select status from waitlist where id = wb.id)::text,'NULL') || ' C=' || coalesce((select status from waitlist where id = wc.id)::text,'NULL')
         || ' B_holds_active=' || coalesce((select count(*) from holds where swim_id = sw and user_id = B and status = 'active')::text,'NULL') || ' C_hold=' || coalesce((select status from holds where id = (select offer_hold_id from waitlist where id = wc.id))::text,'NULL') || ' ';
  -- swim closed by the venue: offer withdrawn and its hold released; reopened: offered again
  select venue_id into vid from swims where id = sw;
  update swims set is_open = false where id = sw; perform private.waitlist_advance(sw);
  res := res || 'closed C=' || coalesce((select status from waitlist where id = wc.id)::text,'NULL') || ' freed_cleared=' || ((select freed_at from waitlist where id = wc.id) is null)
         || ' offer_holds=' || coalesce((select count(*) from holds where swim_id = sw and kind = 'waitlist_offer' and status = 'active')::text,'NULL') || ' ';
  update swims set is_open = true where id = sw; perform private.waitlist_advance(sw);
  res := res || 'reopened C=' || coalesce((select status from waitlist where id = wc.id)::text,'NULL') || ' freed_set_again=' || ((select freed_at from waitlist where id = wc.id) is not null) || ' ';
  blk := (select offer_hold_id from waitlist where id = wc.id);
  -- C claims inside the window: the same hold becomes C's normal 10-minute hold
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',C,'role','authenticated')::text, true);
  r := public.claim_waitlist(wc.id); res := res || 'C_claim_ok=' || coalesce(r->>'ok','NULL') || ' same_hold=' || coalesce(((r->>'hold_id')::uuid = blk)::text,'NULL')
       || ' now=' || coalesce((select kind || '/' || round(extract(epoch from expires_at - now())/60) from holds where id = blk)::text,'NULL') || ' ';
  -- non-race errors are not hidden as 'taken': a closed swim raises
  perform set_config('role','postgres',true); update waitlist set status = 'notified', offer_expires_at = now() + interval '5 minutes', offer_hold_id = null where id = wb.id;  -- legacy offer without a hold
  update holds set status = 'released' where swim_id = sw and status = 'active' and nights && daterange(d1, d2, '[)'); update swims set is_open = false where id = sw;
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',B,'role','authenticated')::text, true);
  begin r := public.claim_waitlist(wb.id); res := res || 'FAIL_closed_masked=' || coalesce(r->>'reason','ok') || ' '; exception when sqlstate 'P0002' then res := res || 'closed_swim_raised '; end;
  perform set_config('request.jwt.claims', json_build_object('sub',C,'role','authenticated')::text, true);
  res := res || 'B_sees_C=' || coalesce((select count(*) from waitlist where id = wc.id and user_id <> C)::text,'NULL') || ' ';
  perform set_config('role','anon',true);
  begin perform public.my_waitlist(); res := res || 'FAIL_anon '; exception when others then res := res || 'anon_refused '; end;
  raise exception 'RESULT: %', res;
end $t$;
