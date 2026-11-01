-- Waitlist test on the TEST project. Runs in one DO block and always rolls back via a final exception carrying the results.
do $t$
declare A uuid := '22222222-2222-2222-2222-222222222222'; B uuid := '33333333-3333-3333-3333-333333333333';
  sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002'; d1 date := current_date + 200; d2 date := current_date + 202;
  ha holds; w waitlist; w2 waitlist; hb holds; res text := ''; ok boolean;
begin
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub',A,'role','authenticated')::text, true);
  ha := public.create_hold(sw, d1, d2, 10); res := res || 'A_hold ';
  perform set_config('request.jwt.claims', json_build_object('sub',B,'role','authenticated')::text, true);
  -- joining a free swim is refused
  begin perform public.join_waitlist('bbbbbbbb-0000-0000-0000-000000000001', d1, d2); res := res || 'FAIL_free_join '; exception when others then res := res || 'free_join_refused '; end;
  w := public.join_waitlist(sw, d1, d2); w2 := public.join_waitlist(sw, d1, d2);
  res := res || case when w.id = w2.id then 'idempotent ' else 'FAIL_dupe ' end;
  -- claim before release loses the race cleanly
  begin perform public.claim_waitlist(w.id); res := res || 'FAIL_claim_early '; exception when sqlstate '23P01' then res := res || 'early_claim_blocked '; end;
  -- B cannot see A's rows; A cannot see B's waitlist
  perform set_config('request.jwt.claims', json_build_object('sub',A,'role','authenticated')::text, true);
  res := res || 'A_sees_B_wait=' || (select count(*) from waitlist where id = w.id) || ' ';
  -- A releases (as the cron/cancel would): runs as definer-ish owner
  perform set_config('role','postgres',true);
  update holds set status = 'released' where id = ha.id;
  res := res || 'status_after_release=' || (select status from waitlist where id = w.id) || ' ';
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub',B,'role','authenticated')::text, true);
  hb := public.claim_waitlist(w.id);
  res := res || 'B_claimed_hold=' || (hb.status) || ' entry=' || (select status from waitlist where id = w.id) || ' ';
  -- anon cannot call
  perform set_config('role','anon',true);
  begin perform public.join_waitlist(sw, d1, d2); res := res || 'FAIL_anon '; exception when others then res := res || 'anon_refused '; end;
  raise exception 'RESULT: %', res;
end $t$;
