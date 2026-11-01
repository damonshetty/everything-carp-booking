-- 016 checks (TEST project). One DO block, rolled back by the final RESULT exception.
do $t$
declare B uuid := '22222222-2222-2222-2222-222222222222'; A uuid := '11111111-1111-1111-1111-111111111111'; S uuid := '33333333-3333-3333-3333-333333333333';
  sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002'; other uuid := 'bbbbbbbb-0000-0000-0000-000000000021';
  d1 date := current_date + 451; d2 date := current_date + 453; res text := ''; blk uuid; ha holds; wb waitlist; n int; r jsonb;
begin
  set constraints holds_waitlist, holds_waitlist_delete immediate;
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub',S,'role','authenticated')::text, true);
  perform set_config('role','postgres',true); res := res || 'is_server_as_staff=' || private.is_server() || ' '; perform set_config('role','authenticated',true);
  -- M2: staff of 900001 cannot block venue 900002's swim, even claiming venue_id 900001
  begin insert into holds (swim_id, venue_id, nights, kind, status) values (other, 900001, daterange(d1,d2,'[)'), 'venue_block', 'active');
        res := res || 'FAIL_cross_venue '; exception when insufficient_privilege then res := res || 'cross_venue_refused '; end;
  -- own swim with a wrong venue_id: venue_id is corrected from the swim
  insert into holds (swim_id, venue_id, nights, kind, status) values (sw, 900002, daterange(d1,d2,'[)'), 'venue_block', 'active') returning id into blk;
  res := res || 'own_block_venue=' || (select venue_id from holds where id = blk) || ' ';
  -- S1: staff may not change a block's dates, only release it
  begin update holds set nights = daterange(d1, d2 + 1, '[)') where id = blk; res := res || 'FAIL_staff_edit '; exception when insufficient_privilege or check_violation then res := res || 'staff_edit_refused '; end;
  update holds set status = 'released' where id = blk; res := res || 'staff_release=' || (select status from holds where id = blk) || ' ';
  -- S1: staff cannot touch an angler hold at their venue
  perform set_config('request.jwt.claims', json_build_object('sub',A,'role','authenticated')::text, true); ha := public.create_hold(sw, d1, d2, 10);
  perform set_config('request.jwt.claims', json_build_object('sub',S,'role','authenticated')::text, true);
  update holds set status = 'released' where id = ha.id; get diagnostics n = row_count; res := res || 'staff_angler_hold_rows=' || n || ' ';
  -- S4 + M1 reason: B waits, A releases -> B offered; staff block cancels; B's claim says venue_closed; DELETE of block re-offers at once
  perform set_config('request.jwt.claims', json_build_object('sub',B,'role','authenticated')::text, true); wb := public.join_waitlist(sw, d1, d2);
  perform set_config('role','postgres',true); update holds set status = 'released' where id = ha.id;
  perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', json_build_object('sub',S,'role','authenticated')::text, true);
  insert into holds (swim_id, venue_id, nights, kind, status) values (sw, 900001, daterange(d1,d2,'[)'), 'venue_block', 'active') returning id into blk;
  perform set_config('request.jwt.claims', json_build_object('sub',B,'role','authenticated')::text, true);
  r := public.claim_waitlist(wb.id); res := res || 'B_claim=' || coalesce(r->>'reason','NULL') || ' ';
  perform set_config('role','postgres',true); delete from holds where id = blk;
  res := res || 'after_delete B=' || coalesce((select status || '/' || coalesce(cancel_reason,'-') from waitlist where id = wb.id),'NULL') || ' ';
  -- S3: priority ends with the reopening. B passes; a stale venue_closed (block gone) gives no priority and is cleared
  update waitlist set status = 'waiting', offer_expires_at = null, cancel_reason = 'venue_closed', cancel_block_id = null where id = wb.id;
  update holds set status = 'released' where id = (select offer_hold_id from waitlist where id = wb.id);
  update waitlist set offer_hold_id = null where id = wb.id;
  res := res || 'stale_priority=' || private.waitlist_reopen_priority('venue_closed', null, daterange(d1,d2,'[)')) || ' ';
  perform private.waitlist_advance(sw);
  res := res || 'stale_cleared=' || ((select cancel_reason from waitlist where id = wb.id) is null) || ' ';
  raise exception 'RESULT: %', res;
end $t$;
