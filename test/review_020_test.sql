-- 020 checks (TEST project): M2 claims pending + code route stub + log, M3 bookable guard, S1 draft sources, S3 venue times, S4 names. Rolled back.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; B uuid := '22222222-2222-2222-2222-222222222222'; S uuid := '33333333-3333-3333-3333-333333333333';
  ADM uuid := '44444444-4444-4444-4444-444444444444'; OW uuid := '55555555-5555-5555-5555-555555555555';
  res text := ''; t text; r jsonb; c uuid; c2 uuid; n int; h uuid; bk uuid; code text; sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  as_user text := 'select set_config(''request.jwt.claims'', json_build_object(''sub'',$1,''role'',''authenticated'')::text, true)';
begin
  set constraints holds_waitlist, holds_waitlist_delete immediate;
  update venues set phone_display = '01632 960010' where id = 900010;  -- fake Ofcom drama number, test only
  perform set_config('role','authenticated',true);
  execute as_user using ADM; perform test_reset_onboarding();
  -- M2: claim is pending; nothing changes publicly; cannot edit yet
  execute as_user using OW; r := claim_test_venue(900010); c := (r->>'claim_id')::uuid; res := res || 'claim=' || coalesce(((r->>'status'))::text, 'NULL') || ' ';
  select count(*) into n from venue_staff where venue_id = 900010; res := res || 'staff_rows=' || coalesce((n)::text, 'NULL') || ' ';
  res := res || 'claimed_by_null=' || coalesce(((select claimed_by is null from venues where id = 900010))::text, 'NULL') || ' ';
  begin perform onb_save_policy(900010, 5, 'no_refund'); res := res || 'FAIL_pending_edit '; exception when insufficient_privilege then res := res || 'pending_edit_refused '; end;
  begin perform code_hash from venue_claims where id = c; res := res || 'FAIL_hash_visible '; exception when insufficient_privilege then res := res || 'hash_hidden '; end;
  -- code route: stub outbox to the published contact, wrong code counted, right code approves
  r := request_claim_code(c); res := res || 'code_to=' || coalesce(((r->>'to'))::text, 'NULL') || ' ';
  select count(*) into n from claim_code_outbox; res := res || 'owner_sees_outbox=' || coalesce((n)::text, 'NULL') || ' ';
  r := verify_claim_code(c, '000000x'); res := res || 'wrong=' || coalesce(((r->>'reason'))::text, 'NULL') || ' ';
  perform set_config('role','postgres',true);
  select substring(body from 'code is ([0-9]{6})') into code from claim_code_outbox where claim_id = c order by id desc limit 1;
  begin update claim_code_outbox set sent_at = now() where claim_id = c; res := res || 'FAIL_sent '; exception when check_violation then res := res || 'code_never_sent '; end;
  perform set_config('role','authenticated',true); execute as_user using B;
  r := verify_claim_code(c, code); res := res || 'other_user_verify=' || coalesce(((r->>'reason'))::text, 'NULL') || ' ';
  execute as_user using OW; r := verify_claim_code(c, code); res := res || 'verify=' || coalesce(((r->>'ok'))::text, 'NULL') || ' ';
  res := res || 'role=' || coalesce(((select role from venue_staff where venue_id = 900010 and user_id = OW))::text, 'NULL') || ' ';
  execute as_user using A; r := claim_test_venue(900010); res := res || 'second_claim=' || coalesce((coalesce(r->>'reason', r->>'status'))::text, 'NULL') || ' ';
  -- plain staff of 900002 claiming 900002: admin approves, role NOT upgraded to owner
  perform set_config('role','postgres',true); insert into venue_staff (venue_id, user_id, role) values (900002, S, 'staff');
  perform set_config('role','authenticated',true); execute as_user using S; r := claim_test_venue(900002); c2 := (r->>'claim_id')::uuid;
  execute as_user using A; begin perform admin_decide_claim(c2, true); res := res || 'FAIL_angler_decide '; exception when insufficient_privilege then res := res || 'angler_decide_refused '; end;
  execute as_user using ADM; r := admin_decide_claim(c2, true); res := res || 'staff_claim=' || r::text || ' '; perform set_config('role','postgres',true);
  res := res || 'staff_role=' || coalesce(((select role from venue_staff where venue_id = 900002 and user_id = S))::text, 'NULL') || ' '; res := res || 'staff_claimed_by_null=' || coalesce(((select claimed_by is null from venues where id = 900002))::text, 'NULL') || ' '; perform set_config('role','authenticated',true); execute as_user using ADM;
  select string_agg(action, '>' order by id) into t from venue_claim_log where claim_id = c; res := res || 'log=' || coalesce((t)::text, 'NULL') || ' ';
  res := res || 'log_has_actor_time=' || coalesce(((select bool_and(actor is not null and at is not null) from venue_claim_log where claim_id = c))::text, 'NULL') || ' ';
  -- M3: stub payouts (charges off) -> online finish refused; direct bookable refused; fixtures OK; removing prices un-books
  execute as_user using OW; perform onb_stripe_stub(900010);
  perform onb_save_lakes(900010, '[{"name":"Big Pit","swims":["Peg 1"]}]'); perform onb_save_prices(900010, '{"night":2500}', 30); perform onb_save_policy(900010, 5, 'no_refund');
  r := onb_finish(900010, true); res := res || 'finish_online=' || coalesce((coalesce(r->>'reason', 'ok'))::text, 'NULL') || ' ';
  perform set_config('role','postgres',true);
  begin update venues set bookable = true where id = 900010; res := res || 'FAIL_bookable '; exception when check_violation then res := res || 'bookable_guard '; end;
  update venue_payouts set charges_enabled = true where venue_id = 900010; update venues set bookable = true where id = 900010; res := res || 'ready_bookable=' || coalesce(((select bookable from venues where id = 900010))::text, 'NULL') || ' ';
  update venue_payouts set charges_enabled = false where venue_id = 900010; res := res || 'charges_off_unbooks=' || coalesce(((select not bookable from venues where id = 900010))::text, 'NULL') || ' ';
  select count(*) into n from venues where bookable and is_test; res := res || 'bookable_fixtures=' || coalesce((n)::text, 'NULL') || ' ';
  delete from prices where venue_id = 900002; res := res || 'no_price_unbooks=' || coalesce(((select not bookable from venues where id = 900002))::text, 'NULL') || ' ';
  -- S1: draft needs source + date
  perform set_config('role','authenticated',true); execute as_user using ADM;
  begin perform admin_save_draft(900010, '{}', null, current_date); res := res || 'FAIL_nosource '; exception when invalid_parameter_value then res := res || 'no_source_refused '; end;
  begin perform admin_save_draft(900010, '{}', 'https://example.com/x', current_date + 1); res := res || 'FAIL_future '; exception when invalid_parameter_value then res := res || 'future_refused '; end;
  perform admin_save_draft(900010, '{}', 'https://example.com/kingfisher', current_date); res := res || 'draft_source=' || coalesce(((select source_url is not null and checked_at is not null from venue_drafts where venue_id = 900010 and status = 'draft'))::text, 'NULL') || ' ';
  -- S3: outbox uses the venue's own times
  perform set_config('role','postgres',true);
  update venues set data = coalesce(data, '{}') || '{"arrive_from":"14:00","leave_by":"10:00"}' where id = 900001;
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(current_date + 601, current_date + 603, '[)'), 'angler', 'converted', A) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, nights, user_id, total_pence, paid_now_pence) values (h, sw, 900001, daterange(current_date + 601, current_date + 603, '[)'), A, 6000, 1800) returning id into bk;
  select body into t from message_outbox where booking_id = bk and kind = 'confirmation'; res := res || 'venue_times=' || coalesce(((t like '%Arrive from 14:00, leave by 10:00%'))::text, 'NULL') || ' ';
  -- S4: diary names visible only to that venue's staff
  insert into holds (swim_id, venue_id, nights, kind, status) values (sw, 900001, daterange(current_date + 611, current_date + 612, '[)'), 'manual', 'converted') returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, nights, total_pence, paid_now_pence, customer_name, entered_by_venue, source)
    values (h, sw, 900001, daterange(current_date + 611, current_date + 612, '[)'), 0, 0, 'Lead Adult', true, 'phone');
  perform set_config('role','authenticated',true); execute as_user using OW;  -- owner of 900010, not staff of 900001
  select count(*) into n from bookings where customer_name = 'Lead Adult'; res := res || 'other_venue_sees_name=' || coalesce((n)::text, 'NULL') || ' ';
  execute as_user using S; select count(*) into n from bookings where customer_name = 'Lead Adult'; res := res || 'own_staff_sees_name=' || coalesce((n)::text, 'NULL') || ' ';
  raise exception 'RESULT: %', res;
end $t$;
