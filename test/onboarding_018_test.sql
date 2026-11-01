-- 018 checks (TEST project). One DO block, rolled back by the final RESULT exception.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; S uuid := '33333333-3333-3333-3333-333333333333';
  ADM uuid := '44444444-4444-4444-4444-444444444444'; OW uuid := '55555555-5555-5555-5555-555555555555';
  sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002'; d1 date := current_date + 501; d2 date := current_date + 503;
  res text := ''; t text; r jsonb; dr uuid; n int; h uuid; bk uuid;
  as_user text := 'select set_config(''request.jwt.claims'', json_build_object(''sub'',$1,''role'',''authenticated'')::text, true)';
begin
  set constraints holds_waitlist, holds_waitlist_delete immediate;
  perform set_config('role','authenticated',true);
  -- admin resets + prepares a draft; angler A cannot
  execute as_user using ADM; perform test_reset_onboarding();
  dr := admin_save_draft(900010, '{"lakes":[{"name":"Big Pit","swims":["Peg 1","Peg 2","Peg 3"]}],"prices":{"night":2500,"day":1000},"deposit_percent":25}', 'https://example.com/kingfisher-test', current_date);
  execute as_user using A; begin perform admin_save_draft(900010, '{}', 'https://example.com/x', current_date); res := res || 'FAIL_angler_draft '; exception when insufficient_privilege then res := res || 'angler_draft_refused '; end;
  execute as_user using OW;
  begin perform claim_test_venue(1); res := res || 'FAIL_real_claim '; exception when insufficient_privilege then res := res || 'real_venue_claim_refused '; end;
  r := claim_test_venue(900010); res := res || 'claim=' || (r->>'ok') || ' ';
  execute as_user using ADM; perform admin_decide_claim((r->>'claim_id')::uuid, true); execute as_user using OW;  -- 020: claims need approval
  execute as_user using A; r := claim_test_venue(900010); res := res || 'second_claim=' || coalesce(r->>'reason','ok') || ' ';
  execute as_user using OW;
  select count(*) into n from lakes where venue_id = 900010; res := res || 'lakes_before_accept=' || n || ' ';
  r := onb_finish(900010, true); res := res || 'finish_early=' || (r->>'missing') || ' ';
  r := onb_stripe_stub(900010); res := res || 'stripe=' || (r->>'account') || ' ';
  r := decide_draft(dr, true); select count(*) into n from swims where venue_id = 900010; res := res || 'accepted_swims=' || n || ' ';
  r := onb_save_lakes(900010, '[{"name":"Big Pit","swims":["Peg 3","Peg 4"]}]'); select count(*) into n from swims where venue_id = 900010; res := res || 'swims_after_edit=' || n || ' ';
  r := onb_save_prices(900010, '{"night":3000}', 150); res := res || 'bad_deposit=' || (r->>'reason') || ' ';
  r := onb_save_prices(900010, '{"night":3000,"day":1200}', 30);
  r := onb_save_policy(900010, 5, 'no_refund');
  r := onb_finish(900010, false); res := res || 'finish_diary=' || (r->>'ok') || ' ' || (select 'bookable=' || bookable || ' diary=' || diary_mode || ' dep=' || deposit_percent from venues where id = 900010) || ' ';
  -- diary bookings: same overlap rule
  select id into h from swims where venue_id = 900010 and name = 'Peg 1';
  r := diary_add_booking(h, d1, d2, 'Test Caller', 'phone', 2000); res := res || 'diary1=' || (r->>'ok') || ' ';
  r := diary_add_booking(h, d1 + 1, d2 + 1, 'Second Caller', 'cash', 0); res := res || 'diary_overlap=' || coalesce(r->>'reason','ok') || ' ';
  execute as_user using S; begin perform diary_add_booking(h, d1 + 5, d1 + 6, 'X', 'phone', 0); res := res || 'FAIL_other_staff '; exception when insufficient_privilege then res := res || 'other_staff_refused '; end;
  -- outbox: angler booking writes confirmation + reminder; cancel voids reminder; nothing can be marked sent
  perform set_config('role','postgres',true);
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(d1,d2,'[)'), 'angler', 'converted', A) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, nights, user_id, total_pence, paid_now_pence) values (h, sw, 900001, daterange(d1,d2,'[)'), A, 6000, 1800) returning id into bk;
  select string_agg(kind, '+' order by kind) into t from message_outbox where booking_id = bk; res := res || 'outbox=' || t || ' ';
  select body into t from message_outbox where booking_id = bk and kind = 'confirmation'; res := res || 'body_has_ref=' || (t like '%Ref EC-%') || ' ';
  update bookings set status = 'cancelled' where id = bk;
  select string_agg(kind || case when void then '(void)' else '' end, '+' order by kind) into t from message_outbox where booking_id = bk; res := res || 'after_cancel=' || t || ' ';
  begin update message_outbox set sent_at = now() where booking_id = bk; res := res || 'FAIL_sent '; exception when check_violation then res := res || 'mark_sent_refused '; end;
  select count(*) into n from message_outbox o join bookings b on b.id = o.booking_id where b.user_id is null; res := res || 'diary_msgs=' || n || ' ';
  select count(*) into n from venues where bookable; res := res || 'bookable_venues=' || n || ' ';
  raise exception 'RESULT: %', res;
end $t$;
