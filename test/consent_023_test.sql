-- 023 checks (TEST project): consent stored + RLS, venue cannot read, withdraw + token unsubscribe, manual entries excluded, anonymisation idempotent. Rolled back.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; B uuid := '22222222-2222-2222-2222-222222222222'; S uuid := '33333333-3333-3333-3333-333333333333';
  res text := ''; r jsonb; n int; h uuid; tok uuid; bA uuid; bB uuid; bM uuid; bR uuid; sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002';
  as_user text := 'select set_config(''request.jwt.claims'', json_build_object(''sub'',$1,''role'',''authenticated'')::text, true)';
begin
  set constraints holds_waitlist, holds_waitlist_delete immediate;
  update private.settings set value = 'on' where key = 'retention_exempt_opted_in';  -- this older test checks the exemption path; default is now 'off' (025)
  delete from marketing_consent where user_id in (A, B);
  perform set_config('role','authenticated',true);
  -- default: no row = not opted in
  execute as_user using A; select count(*) into n from marketing_consent; res := res || 'default_rows=' || n || ' ';
  r := set_marketing_consent(true, 'web'); res := res || 'optin=' || (r->>'ok') || ' ';
  res := res || 'stored=' || (select opted_in::text || '/' || wording_version || '/' || source || '/' || (consented_at is not null)::text from marketing_consent) || ' ';
  select unsubscribe_token into tok from marketing_consent;
  begin update marketing_consent set opted_in = false; get diagnostics n = row_count; res := res || 'direct_update_rows=' || n || ' ';
    exception when insufficient_privilege then res := res || 'direct_update_refused '; end;
  begin perform set_marketing_consent(true, 'web', 'mk-v999'); res := res || 'FAIL_bad_version '; exception when others then res := res || 'bad_version_refused '; end;
  execute as_user using B; select count(*) into n from marketing_consent; res := res || 'B_sees_rows=' || n || ' ';
  execute as_user using S; select count(*) into n from marketing_consent; res := res || 'venue_sees_rows=' || n || ' ';
  select count(*) into n from marketing_consent_log; res := res || 'venue_sees_log=' || n || ' ';
  -- withdraw via account toggle, then opt back in, then token unsubscribe signed out
  execute as_user using A; perform set_marketing_consent(false, 'account'); res := res || 'withdrawn=' || (select (not opted_in and withdrawn_at is not null)::text from marketing_consent) || ' ';
  perform set_marketing_consent(true, 'app'); select unsubscribe_token into tok from marketing_consent;  -- S7: token rotates on re-opt-in
  perform set_config('role','anon',true); perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  r := unsubscribe_by_token(tok); res := res || 'unsub=' || (r->>'ok') || ' ';
  r := unsubscribe_by_token(gen_random_uuid()); res := res || 'unsub_bad_token=' || (r->>'ok') || ' ';
  perform set_config('role','postgres',true);
  res := res || 'after_unsub=' || (select opted_in::text || '/' || source from marketing_consent where user_id = A) || ' ';
  res := res || 'log_rows=' || (select count(*) from marketing_consent_log where user_id = A) || ' ';
  -- opt A back in; B never opts in. Old bookings (fished 2 years ago) + a recent one + a venue manual one.
  update marketing_consent set opted_in = true where user_id = A;
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(current_date - 740, current_date - 739, '[)'), 'angler', 'converted', A) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, user_id, nights, total_pence, customer_name, party) values (h, sw, 900001, A, daterange(current_date - 740, current_date - 739, '[)'), 3000, 'Opted In Angler', '[{"name":"Pal One","type":"guest"}]') returning id into bA;
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(current_date - 730, current_date - 729, '[)'), 'angler', 'converted', B) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, user_id, nights, total_pence, customer_name, party) values (h, sw, 900001, B, daterange(current_date - 730, current_date - 729, '[)'), 3000, 'Not Opted Angler', '[{"name":"Pal Two","type":"angler"}]') returning id into bB;
  insert into holds (swim_id, venue_id, nights, kind, status) values (sw, 900001, daterange(current_date - 720, current_date - 719, '[)'), 'manual', 'converted') returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, nights, total_pence, customer_name, entered_by_venue, source) values (h, sw, 900001, daterange(current_date - 720, current_date - 719, '[)'), 2500, 'Phone Caller', true, 'phone') returning id into bM;
  insert into booking_venue_private (booking_id, venue_id, phone, notes) values (bM, 900001, '01632 960999', 'pays cash');
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(current_date - 100, current_date - 99, '[)'), 'angler', 'converted', B) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, user_id, nights, total_pence, customer_name) values (h, sw, 900001, B, daterange(current_date - 100, current_date - 99, '[)'), 3000, 'Recent Angler') returning id into bR;
  res := res || 'owner_manual=' || (select data_owner from bookings where id = bM) || ' owner_online=' || (select data_owner from bookings where id = bB) || ' ';
  -- marketing audience contains only opted-in accounts, never diary names
  res := res || 'audience=' || (select count(*) from private.marketing_audience() where user_id in (A, B)) || ' ';
  res := res || 'audience_has_A=' || exists (select 1 from private.marketing_audience() where user_id = A) || ' ';
  res := res || 'manual_in_audience=' || exists (select 1 from private.marketing_audience() a join bookings b on b.user_id = a.user_id where b.id = bM) || ' ';
  n := private.anonymise_old_bookings(); res := res || 'run1_mine=' || (select count(*) from bookings where id in (bA,bB,bM,bR) and anonymised_at is not null) || ' ';
  res := res || 'B_name=' || coalesce((select customer_name from bookings where id = bB), 'NULL') || ' B_party=' || (select party->0->>'name' from bookings where id = bB) || ' ';
  res := res || 'B_amount_kept=' || (select total_pence from bookings where id = bB) || ' ';
  res := res || 'M_name=' || coalesce((select customer_name from bookings where id = bM), 'NULL') || ' M_phone=' || coalesce((select phone from booking_venue_private where booking_id = bM), 'NULL') || ' M_notes=' || coalesce((select notes from booking_venue_private where booking_id = bM), 'NULL') || ' ';
  res := res || 'A_kept=' || coalesce((select customer_name from bookings where id = bA), 'NULL') || ' recent_kept=' || coalesce((select customer_name from bookings where id = bR), 'NULL') || ' ';
  n := private.anonymise_old_bookings(); res := res || 'run2_changed=' || n || ' ';
  res := res || 'cron=' || exists (select 1 from cron.job where jobname = 'retention-nightly' and schedule = '15 3 * * *') || ' ';
  raise exception 'RESULT: %', res;
end $t$;
