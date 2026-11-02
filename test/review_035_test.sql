-- 035 checks (TEST, rolled back): only business-flagged numbers ever appear; clubs point to website; unsure = hidden; postcode field only.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002'; h uuid; b uuid; res text := ''; rb text; ics text; ar date := current_date + 4000;
begin
  set constraints holds_waitlist, holds_waitlist_delete immediate;
  res := res || 'default_false=' || (select column_default from information_schema.columns where table_name = 'venues' and column_name = 'contact_phone_is_business') || ' ';
  -- unflagged venue: number must not appear
  update venues set contact_phone_is_business = false, data = data || '{"bailiff_phone": "07700 900111", "gate_postcode": "SEC 1RY"}' where id = 900001;
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(ar, ar + 1, '[)'), 'angler', 'converted', A) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, user_id, nights, total_pence, customer_name) values (h, sw, 900001, A, daterange(ar, ar + 1, '[)'), 3000, 'T') returning id into b;
  select body into rb from message_outbox where booking_id = b and kind = 'reminder'; select attachment into ics from message_outbox where booking_id = b and kind = 'confirmation';
  res := res || 'unflagged_hidden=' || (rb not like '%01632 960001%' and ics not like '%01632 960001%' and rb like '%Venue contact: see the venue page.%') || ' ';
  res := res || 'no_mobiles=' || (rb !~ '07700' and ics !~ '07700' and rb !~* 'bailiff' and ics !~* 'bailiff') || ' ';
  res := res || 'postcode_field_only=' || (position('LOCATION:Example Lakes (TEST - not a real venue)\, TE5 7AA' in replace(ics, E'\r\n ', '')) > 0 and ics not like '%SEC 1RY%') || ' ';
  res := res || 'ics_directions=' || (replace(ics, E'\r\n ', '') like '%destination=TE5\%207AA%') || ' ';
  delete from message_outbox where booking_id = b; delete from bookings where id = b; delete from holds where id = h;
  -- flagged venue: number shown
  update venues set contact_phone_is_business = true where id = 900001;
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(ar, ar + 1, '[)'), 'angler', 'converted', A) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, user_id, nights, total_pence, customer_name) values (h, sw, 900001, A, daterange(ar, ar + 1, '[)'), 3000, 'T') returning id into b;
  select body into rb from message_outbox where booking_id = b and kind = 'reminder';
  res := res || 'flagged_shown=' || (rb like '%Venue contact: 01632 960001.%') || ' ';
  -- club water: website line, never a number, even if flagged
  update venues set contact_phone_is_business = true where id = 900003;
  res := res || 'club=' || (select private.public_contact(v) from venues v where id = 900003) || ' ';
  res := res || 'stored_clean=' || (not exists (select 1 from message_outbox m join venues v on v.id = m.venue_id where v.is_test and m.sent_at is null and (m.body ~* 'bailiff' or coalesce(m.attachment, '') ~* 'bailiff'))) || ' ';
  raise exception 'RESULT: %', res;
end $t$;
