-- Venue override of a live waitlist offer (TEST project). One DO block, rolled back by the final RESULT exception.
-- A = angler-a holds, B then C join; A releases -> B offered (system hold). Staff (333 = venue staff) blocks: B withdrawn, keeps place.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; B uuid := '22222222-2222-2222-2222-222222222222'; S uuid := '33333333-3333-3333-3333-333333333333';
  sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002'; d1 date := current_date + 431; d2 date := current_date + 433;
  ha holds; wb waitlist; wa waitlist; vid bigint; oh uuid; blk uuid; res text := ''; r jsonb;
begin
  set constraints holds_waitlist, holds_waitlist_delete immediate;
  select venue_id into vid from swims where id = sw;
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub',S,'role','authenticated')::text, true); ha := public.create_hold(sw, d1, d2, 10);
  perform set_config('request.jwt.claims', json_build_object('sub',B,'role','authenticated')::text, true); wb := public.join_waitlist(sw, d1, d2);
  perform set_config('request.jwt.claims', json_build_object('sub',A,'role','authenticated')::text, true); wa := public.join_waitlist(sw, d1, d2);
  perform set_config('role','postgres',true); update waitlist set created_at = now() - interval '1 minute' where id = wb.id;
  update holds set status = 'released' where id = ha.id;
  oh := (select offer_hold_id from waitlist where id = wb.id);
  res := res || 'B=' || coalesce((select status from waitlist where id = wb.id),'NULL') || ' offer_hold=' || coalesce((select status from holds where id = oh),'NULL') || ' ';
  -- angler A (not staff) still cannot take or block it
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',A,'role','authenticated')::text, true);
  begin perform public.create_hold(sw, d1, d2, 10); res := res || 'FAIL_A_hold '; exception when exclusion_violation then res := res || 'A_hold_refused '; end;
  begin insert into holds (swim_id, venue_id, nights, kind, status) values (sw, vid, daterange(d1,d2,'[)'), 'venue_block', 'active'); res := res || 'FAIL_A_block ';
  exception when insufficient_privilege or exclusion_violation then res := res || 'A_block_refused(' || sqlstate || ') '; end;
  perform set_config('role','postgres',true); res := res || 'B_still=' || coalesce((select status from waitlist where id = wb.id),'NULL') || ' '; perform set_config('role','authenticated',true);
  -- venue staff blocks overlapping dates: succeeds, offer withdrawn, hold released, B keeps place 1
  perform set_config('request.jwt.claims', json_build_object('sub',S,'role','authenticated')::text, true);
  insert into holds (swim_id, venue_id, nights, kind, status) values (sw, vid, daterange(d1, d1 + 1, '[)'), 'venue_block', 'active') returning id into blk;
  res := res || 'staff_block=' || coalesce((select status from holds where id = blk),'NULL') || ' offer_hold_now=' || coalesce((select status from holds where id = oh),'NULL') || ' ';
  perform set_config('request.jwt.claims', json_build_object('sub',B,'role','authenticated')::text, true);
  res := res || 'B_now=' || coalesce((select status || '/pos' || queue_pos || '/' || coalesce(cancel_reason,'-') from public.my_waitlist() where id = wb.id),'NULL') || ' ';
  r := public.claim_waitlist(wb.id); res := res || 'B_claim=' || coalesce(r->>'reason','NULL') || ' ';
  perform set_config('request.jwt.claims', json_build_object('sub',A,'role','authenticated')::text, true);
  res := res || 'A_now=' || coalesce((select status || '/pos' || queue_pos from public.my_waitlist() where id = wa.id),'NULL') || ' ';
  res := res || 'map=' || coalesce((select string_agg(state, ',') from swim_availability where swim_id = sw and nights && daterange(d1,d2,'[)')),'NULL') || ' ';
  -- even if A were ahead in the queue, the venue-cancelled angler B is offered first when the dates reopen
  perform set_config('role','postgres',true); update waitlist set created_at = now() - interval '2 minutes' where id = wa.id;
  -- block lifted is offered again and the note clears
  perform set_config('role','postgres',true); update holds set status = 'released' where id = blk;
  res := res || 'lifted B=' || coalesce((select status || '/' || coalesce(cancel_reason,'-') || '/win' || round(extract(epoch from offer_expires_at - now())/60) from waitlist where id = wb.id),'NULL')
         || ' A=' || coalesce((select status from waitlist where id = wa.id),'NULL') || ' B_hold=' || coalesce((select h.kind || '/' || h.status from holds h join waitlist w on w.offer_hold_id = h.id where w.id = wb.id),'NULL') || ' ';
  raise exception 'RESULT: %', res;
end $t$;
