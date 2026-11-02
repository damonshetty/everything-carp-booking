-- 024 checks (TEST project): channel, token rotation, unsubscribe wording, config switches, retention of outbox/waitlist/holds/claim logs. Rolled back.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; B uuid := '22222222-2222-2222-2222-222222222222';
  res text := ''; r jsonb; n int; h uuid; t1 uuid; t2 uuid; t3 uuid; bA uuid; bB uuid; sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  as_user text := 'select set_config(''request.jwt.claims'', json_build_object(''sub'',$1,''role'',''authenticated'')::text, true)';
begin
  set constraints holds_waitlist, holds_waitlist_delete immediate;
  update private.settings set value = 'on' where key = 'retention_exempt_opted_in';  -- this older test checks the exemption path; default is now 'off' (025)
  delete from marketing_consent where user_id in (A, B);
  perform set_config('role','authenticated',true); execute as_user using A;
  r := set_marketing_consent(true, 'web'); res := res || 'channel=' || (r->>'channel') || ' version=' || (select wording_version from marketing_consent) || ' ';
  res := res || 'wording_by_email=' || ((select wording from marketing_consent_log order by id desc limit 1) like '%by email%') || ' ';
  select unsubscribe_token into t1 from marketing_consent;
  perform set_marketing_consent(true, 'app'); select unsubscribe_token into t2 from marketing_consent; res := res || 'same_token_when_already_in=' || (t1 = t2) || ' ';
  perform set_marketing_consent(false, 'account'); perform set_marketing_consent(true, 'app'); select unsubscribe_token into t2 from marketing_consent; res := res || 'new_token_on_reoptin=' || (t1 <> t2) || ' ';
  perform set_config('role','anon',true); perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  res := res || 'old_token_dead=' || ((unsubscribe_by_token(t1))->>'ok') || ' '; res := res || 'unsub=' || ((unsubscribe_by_token(t2))->>'ok') || ' ';
  res := res || 'reuse_after_unsub=' || ((unsubscribe_by_token(t2))->>'ok') || ' ';
  perform set_config('role','postgres',true);
  res := res || 'unsub_log_wording=' || ((select wording from marketing_consent_log where user_id = A and source = 'unsubscribe_link' order by id desc limit 1) is not null) || ' ';
  update marketing_consent set opted_in = true where user_id = A;
  -- old bookings for A (opted in) and B (not)
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(current_date - 740, current_date - 739, '[)'), 'angler', 'converted', A) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, user_id, nights, total_pence, customer_name, party) values (h, sw, 900001, A, daterange(current_date - 740, current_date - 739, '[)'), 3000, 'Opted In Angler', '[{"name":"Kid","type":"junior"}]') returning id into bA;
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(current_date - 250, current_date - 249, '[)'), 'angler', 'converted', B) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, user_id, nights, total_pence, customer_name) values (h, sw, 900001, B, daterange(current_date - 250, current_date - 249, '[)'), 3000, 'Eight Months Ago') returning id into bB;
  perform private.anonymise_old_bookings(); res := res || 'exempt_on_A_kept=' || coalesce((select customer_name from bookings where id = bA), 'NULL') || ' 8mo_kept=' || coalesce((select customer_name from bookings where id = bB), 'NULL') || ' ';
  update private.settings set value = 'off' where key = 'retention_exempt_opted_in';
  perform private.anonymise_old_bookings(); res := res || 'exempt_off_A=' || coalesce((select customer_name from bookings where id = bA), 'NULL') || ' A_party=' || (select party->0->>'name' from bookings where id = bA) || ' ';
  update private.settings set value = '6' where key = 'retention_months_bookings';
  perform private.anonymise_old_bookings(); res := res || 'months6_8mo=' || coalesce((select customer_name from bookings where id = bB), 'NULL') || ' ';
  res := res || 'rerun=' || private.anonymise_old_bookings() || ' ';
  -- other tables
  insert into waitlist (user_id, swim_id, venue_id, nights, status) values (B, sw, 900001, daterange(current_date - 800, current_date - 799, '[)'), 'left');
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(current_date - 900, current_date - 899, '[)'), 'angler', 'expired', B) returning id into h;
  insert into venue_claim_log (claim_id, venue_id, actor, action, at) select id, venue_id, user_id, 'requested', now() - interval '400 days' from venue_claims limit 1;
  r := private.retention_other(); res := res || 'other=' || r::text || ' ';
  res := res || 'old_hold_unlinked=' || ((select user_id from holds where id = h) is null) || ' ';
  res := res || 'rerun_other=' || private.retention_other()::text || ' ';
  res := res || 'cron2=' || (select count(*) from cron.job where jobname like 'retention%') || ' ';  -- 025: one nightly runner
  raise exception 'RESULT: %', res;
end $t$;
