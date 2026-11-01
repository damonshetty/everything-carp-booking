-- Fair waitlist test on the TEST project. One DO block, always rolled back by the final exception carrying the results.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; B uuid := '22222222-2222-2222-2222-222222222222'; C uuid := '33333333-3333-3333-3333-333333333333';
  sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002'; d1 date := current_date + 210; d2 date := current_date + 212;
  ha holds; wb waitlist; wc waitlist; r jsonb; res text := ''; blk uuid; vid bigint;
  procedure_as text;
begin
  set constraints all immediate;  -- fire the deferred offer trigger inside this test transaction
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub',A,'role','authenticated')::text, true); ha := public.create_hold(sw, d1, d2, 10);
  perform set_config('request.jwt.claims', json_build_object('sub',B,'role','authenticated')::text, true); wb := public.join_waitlist(sw, d1, d2);
  perform set_config('request.jwt.claims', json_build_object('sub',C,'role','authenticated')::text, true); wc := public.join_waitlist(sw, d1, d2);
  res := res || 'C_pos=' || (select queue_pos from public.my_waitlist() where id = wc.id) || ' ';
  perform set_config('role','postgres',true); update holds set status = 'released' where id = ha.id;
  res := res || 'after_release B=' || (select status from waitlist where id = wb.id) || ' C=' || (select status from waitlist where id = wc.id)
         || ' window_min=' || (select round(extract(epoch from offer_expires_at - now())/60) from waitlist where id = wb.id) || ' ';
  perform set_config('role','authenticated',true); r := public.claim_waitlist(wc.id); res := res || 'C_early=' || (r->>'reason') || ' ';
  -- B's 30 min passes without a claim: turn passes to C
  perform set_config('role','postgres',true); update waitlist set offer_expires_at = now() - interval '1 minute' where id = wb.id; perform private.waitlist_advance(sw);
  res := res || 'after_expiry B=' || (select status from waitlist where id = wb.id) || ' C=' || (select status from waitlist where id = wc.id) || ' ';
  -- venue blocks the dates: offer withdrawn; block removed: offered again
  select venue_id into vid from swims where id = sw;
  insert into holds (swim_id, venue_id, nights, kind, status) values (sw, vid, daterange(d1, d2, '[)'), 'venue_block', 'active') returning id into blk;
  perform private.waitlist_advance(sw); res := res || 'blocked C=' || (select status from waitlist where id = wc.id) || ' ';
  update holds set status = 'released' where id = blk;
  res := res || 'unblocked C=' || (select status from waitlist where id = wc.id) || ' freed_set=' || ((select freed_at from waitlist where id = wc.id) is not null) || ' ';
  -- someone else grabs it (e.g. a direct booking) before C taps: C misses, goes back to waiting with missed_at
  insert into holds (swim_id, venue_id, nights, kind, user_id, status, expires_at) values (sw, vid, daterange(d1, d2, '[)'), 'angler', A, 'active', now() + interval '10 minutes');
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',C,'role','authenticated')::text, true);
  r := public.claim_waitlist(wc.id); res := res || 'C_miss=' || (r->>'reason') || ' C=' || (select status from public.my_waitlist() where id = wc.id)
       || ' missed=' || ((select missed_at from public.my_waitlist() where id = wc.id) is not null) || ' ';
  -- release again, C claims inside the window
  perform set_config('role','postgres',true); update holds set status = 'released' where swim_id = sw and nights = daterange(d1, d2, '[)') and status = 'active';
  perform set_config('role','authenticated',true); r := public.claim_waitlist(wc.id); res := res || 'C_claim_ok=' || (r->>'ok') || ' ';
  res := res || 'B_sees_C=' || (select count(*) from waitlist where id = wc.id and user_id <> C) || ' ';
  perform set_config('role','anon',true);
  begin perform public.my_waitlist(); res := res || 'FAIL_anon '; exception when others then res := res || 'anon_refused '; end;
  raise exception 'RESULT: %', res;
end $t$;
