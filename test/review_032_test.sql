-- 032 checks (TEST project): outbox is transactional-only with one confirmation + a reminder 24h before arrival;
-- nightly data checks catch deliberate faults. Rolled back.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002'; h uuid; b uuid; res text := ''; r jsonb; ar date := current_date + 4000; due timestamptz;
begin
  set constraints holds_waitlist, holds_waitlist_delete immediate;
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(ar, ar + 1, '[)'), 'angler', 'converted', A) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, user_id, nights, total_pence, customer_name) values (h, sw, 900001, A, daterange(ar, ar + 1, '[)'), 3000, 'T') returning id into b;
  res := res || 'confirmations=' || (select count(*) from message_outbox where booking_id = b and kind = 'confirmation') || ' ';
  select send_after into due from message_outbox where booking_id = b and kind = 'reminder';
  res := res || 'reminder_24h=' || (due = ((ar::timestamp + coalesce(nullif((select data->>'arrive_from' from venues where id = 900001), ''), '12:00')::time) at time zone 'Europe/London') - interval '24 hours') || ' ';
  res := res || 'all_transactional=' || (not exists (select 1 from message_outbox where booking_id = b and category <> 'transactional')) || ' ';
  begin insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body, category) values (b, 900001, A, 'cancellation', 's', 'b', 'marketing'); res := res || 'FAIL_marketing ';
  exception when check_violation then res := res || 'marketing_refused '; end;
  begin update message_outbox set sent_at = now() where booking_id = b; res := res || 'FAIL_sent ';
  exception when check_violation then res := res || 'send_refused '; end;
  -- clean run
  r := private.run_data_checks(); res := res || 'clean_ok=' || (r->>'ok') || ' ';
  -- deliberate faults: a table without RLS, a leaky policy, a stale active hold
  create table public.zz_no_rls (id int);
  create policy zz_leak on public.bookings for select to authenticated using (true);
  insert into holds (swim_id, venue_id, nights, kind, status, user_id, expires_at) values (sw, 900001, daterange(ar + 10, ar + 11, '[)'), 'angler', 'active', A, now() - interval '1 hour');
  delete from ops_alerts where source = 'data_checks';
  r := private.run_data_checks();
  res := res || 'fault_ok=' || (r->>'ok') || ' rls_missing=' || (r->>'rls_missing') || ' leak=' || ((r->>'cross_user_bookings_visible')::int > 0)
    || ' stale_found=' || (r->>'stale_active_holds') || ' stale_left=' || (select count(*) from holds where status = 'active' and expires_at < now() - interval '10 minutes')
    || ' alerts=' || (select count(*) from ops_alerts where source = 'data_checks') || ' ';
  raise exception 'RESULT: %', res;
end $t$;
