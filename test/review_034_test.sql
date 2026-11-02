-- 034 checks (TEST project): reminder has rules link, arrival time, how to cancel, venue contact, no marketing; confirmation has a valid .ics. Rolled back.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; sw uuid := 'bbbbbbbb-0000-0000-0000-000000000002'; h uuid; b uuid; res text := ''; rb text; ics text; ar date := current_date + 4000;
begin
  set constraints holds_waitlist, holds_waitlist_delete immediate;
  insert into holds (swim_id, venue_id, nights, kind, status, user_id) values (sw, 900001, daterange(ar, ar + 2, '[)'), 'angler', 'converted', A) returning id into h;
  insert into bookings (hold_id, swim_id, venue_id, user_id, nights, total_pence, customer_name) values (h, sw, 900001, A, daterange(ar, ar + 2, '[)'), 3000, 'T') returning id into b;
  select body into rb from message_outbox where booking_id = b and kind = 'reminder';
  res := res || 'rules_link=' || (rb like '%/venue/' || (select slug from venues where id = 900001) || '#rules%') || ' ';
  res := res || 'arrival_time=' || (rb like '%Arrival time: from 12:00%') || ' ';
  res := res || 'how_cancel=' || (rb like '%To cancel, open https://booking.everythingcarp.invalid/bookings/' || b || '%') || ' ';
  res := res || 'contact=' || (rb like '%Venue contact: venue 01632 960001, bailiff 01632 960101%') || ' ';
  res := res || 'no_marketing=' || (rb !~* '(offer|discount|newsletter|promo|deal|subscribe|sale)') || ' ';
  select attachment into ics from message_outbox where booking_id = b and kind = 'confirmation';
  res := res || 'ics=' || (ics like 'BEGIN:VCALENDAR%END:VCALENDAR' || E'\r\n') || ' ';
  res := res || 'uid_invalid=' || (ics like '%UID:' || b || '@booking.everythingcarp.invalid%') || ' ';
  res := res || 'dtstart=' || (ics like '%DTSTART;TZID=Europe/London:' || to_char(ar, 'YYYYMMDD') || 'T120000%') || ' ';
  res := res || 'folded=' || (not exists (select 1 from unnest(string_to_array(ics, E'\r\n')) l where octet_length(l) > 75)) || ' ';
  res := res || 'mime=' || ((select attachment_mime from message_outbox where booking_id = b and kind = 'confirmation') like 'text/calendar%') || ' ';
  res := res || 'unsent=' || (not exists (select 1 from message_outbox where booking_id = b and sent_at is not null)) || ' ';
  res := res || 'backfill_missing=' || (select count(*) from message_outbox m join venues v on v.id = m.venue_id where m.kind = 'confirmation' and v.is_test and m.attachment is null);
  raise exception 'RESULT: %', res;
end $t$;
