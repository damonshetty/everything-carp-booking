-- 034 (Marketing Research round 2, TEST): transactional reminder carries rules link, arrival time, how to cancel and venue contact;
-- confirmation row carries an .ics attachment (UID domain stays the .invalid placeholder). Nothing is ever sent (sent_at stays null).
alter table public.message_outbox add column if not exists attachment_name text, add column if not exists attachment_mime text, add column if not exists attachment text;

create or replace function private.ics_fold(l text) returns text language plpgsql immutable as $$
declare out text := ''; cur text := ''; n int := 0; ch text; b int;
begin
  foreach ch in array regexp_split_to_array(l, '') loop b := octet_length(ch);
    if n + b > 75 then out := out || cur || E'\r\n'; cur := ' '; n := 1; end if; cur := cur || ch; n := n + b; end loop;
  return out || cur;
end $$;
create or replace function private.ics_esc(t text) returns text language sql immutable as $$
  select replace(replace(replace(replace(coalesce(t,''), '\', '\\'), E'\n', '\n'), ',', '\,'), ';', '\;') $$;
create or replace function private.ics_hhmm(t text) returns text language sql immutable as $$
  select case when t ~ '^\d{1,2}:\d{2}$' then lpad(split_part(t, ':', 1), 2, '0') || split_part(t, ':', 2) else '1200' end $$;

-- Mirrors shared/src/ics.ts (bookingIcs) for the outbox copy.
create or replace function private.booking_ics(p_booking uuid) returns text language plpgsql stable security definer set search_path = 'public' as $$
declare b bookings; v venues; sw text; af text; lb text; descr text; ls text[];
begin
  select * into b from bookings where id = p_booking; select * into v from venues where id = b.venue_id; select name into sw from swims where id = b.swim_id;
  af := coalesce(nullif(v.data->>'arrive_from', ''), '12:00'); lb := coalesce(nullif(v.data->>'leave_by', ''), '11:00');
  descr := concat_ws(E'\n', 'Booking ' || b.ref || ' · ' || coalesce(sw, 'Swim'), 'Arrive from ' || af || ', leave by ' || lb,
    case when v.data->>'bailiff_phone' is not null then 'Bailiff: ' || (v.data->>'bailiff_phone') end, 'Everything Carp (test build)');
  ls := array['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Everything Carp//Booking//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH',
    'BEGIN:VTIMEZONE','TZID:Europe/London','BEGIN:DAYLIGHT','TZOFFSETFROM:+0000','TZOFFSETTO:+0100','TZNAME:BST','DTSTART:19700329T010000','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU','END:DAYLIGHT',
    'BEGIN:STANDARD','TZOFFSETFROM:+0100','TZOFFSETTO:+0000','TZNAME:GMT','DTSTART:19701025T020000','RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU','END:STANDARD','END:VTIMEZONE',
    'BEGIN:VEVENT', 'UID:' || b.id || '@booking.everythingcarp.invalid', 'DTSTAMP:' || to_char(now() at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"'),
    'DTSTART;TZID=Europe/London:' || to_char(lower(b.nights), 'YYYYMMDD') || 'T' || private.ics_hhmm(af) || '00',
    'DTEND;TZID=Europe/London:' || to_char(upper(b.nights), 'YYYYMMDD') || 'T' || private.ics_hhmm(lb) || '00',
    'SUMMARY:' || private.ics_esc('Fishing: ' || v.name || ' (' || coalesce(sw, 'Swim') || ')'),
    'LOCATION:' || private.ics_esc(concat_ws(', ', v.name, nullif(v.data->>'gate_postcode', ''), v.postcode)),
    'DESCRIPTION:' || private.ics_esc(descr),
    'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Fishing trip tomorrow','TRIGGER:-P1D','END:VALARM','END:VEVENT','END:VCALENDAR'];
  return (select string_agg(private.ics_fold(x), E'\r\n') from unnest(ls) x) || E'\r\n';
end $$;
revoke all on function private.booking_ics(uuid) from public;

create or replace function private.outbox_on_booking() returns trigger language plpgsql security definer set search_path = 'public' as $$
declare v venues; sw text; a date; d date; dt text; af text; lb text; base text := 'https://booking.everythingcarp.invalid'; contact text; cancel text;
begin
  if new.user_id is null then return null; end if;  -- phone/cash diary bookings have no angler account to message
  select * into v from venues where id = new.venue_id; select name into sw from swims where id = new.swim_id;
  af := coalesce(nullif(v.data->>'arrive_from', ''), '12:00'); lb := coalesce(nullif(v.data->>'leave_by', ''), '11:00');
  a := lower(new.nights); d := upper(new.nights); dt := to_char(a, 'FMDy FMDD FMMon YYYY') || ' to ' || to_char(d, 'FMDy FMDD FMMon YYYY');
  contact := concat_ws(', ', case when v.phone_display is not null then 'venue ' || v.phone_display end, case when nullif(v.data->>'bailiff_phone','') is not null then 'bailiff ' || (v.data->>'bailiff_phone') end);
  cancel := 'To cancel, open ' || base || '/bookings/' || new.id || ' and tap Cancel booking. ' ||
    case when v.cancel_after = 'full_refund' then 'You get all your money back if you cancel before arrival.'
         else 'Free cancellation up to ' || coalesce(v.cancel_free_days, 0) || ' days before arrival.' end;
  if tg_op = 'INSERT' and new.status = 'confirmed' then
    insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body, attachment_name, attachment_mime, attachment) values (new.id, new.venue_id, new.user_id, 'confirmation',
      'Booking confirmed: ' || v.name || ' (' || new.ref || ')',
      'Your swim ' || sw || ' at ' || v.name || ' is booked, ' || dt || '.' || E'\n' || 'Arrive from ' || af || ', leave by ' || lb || '.' || E'\n' ||
      'Paid now £' || to_char(new.paid_now_pence / 100.0, 'FM999990.00') || '.' || E'\n' || cancel || E'\n' ||
      'Arrival info: ' || base || '/bookings/' || new.id || '/arrival' || E'\n' || 'Ref ' || new.ref || '. Calendar file attached.',
      'everything-carp-' || regexp_replace(new.ref, '[^\w-]', '', 'g') || '.ics', 'text/calendar; charset=utf-8', private.booking_ics(new.id)) on conflict do nothing;
    insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body, send_after) values (new.id, new.venue_id, new.user_id, 'reminder',
      'Reminder: ' || v.name || ' on ' || to_char(a, 'FMDy FMDD FMMon'),
      'Your swim ' || sw || ' at ' || v.name || ', ' || dt || '.' || E'\n' ||
      'Arrival time: from ' || af || ' (leave by ' || lb || ').' || E'\n' ||
      'Venue rules: ' || base || '/venue/' || v.slug || '#rules' || E'\n' ||
      'Arrival info: ' || base || '/bookings/' || new.id || '/arrival' || E'\n' ||
      cancel || E'\n' ||
      'Venue contact: ' || coalesce(nullif(contact, ''), 'not listed yet') || '.' || E'\n' || 'Ref ' || new.ref || '.',
      greatest(now(), ((a::timestamp + case when af ~ '^\d{1,2}:\d{2}$' then af::time else time '12:00' end) at time zone 'Europe/London') - interval '24 hours')) on conflict do nothing;
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    update message_outbox set void = true where booking_id = new.id and kind = 'reminder';
    insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body) values (new.id, new.venue_id, new.user_id, 'cancellation',
      'Booking cancelled: ' || v.name || ' (' || new.ref || ')', 'Your booking for ' || sw || ', ' || dt || ' is cancelled.') on conflict do nothing;
  end if;
  return null;
end $$;

-- Backfill .ics on existing TEST confirmation rows (still unsent).
update public.message_outbox m set attachment_name = 'everything-carp-' || regexp_replace(b.ref, '[^\w-]', '', 'g') || '.ics', attachment_mime = 'text/calendar; charset=utf-8', attachment = private.booking_ics(b.id)
  from public.bookings b join public.venues v on v.id = b.venue_id where m.booking_id = b.id and m.kind = 'confirmation' and v.is_test and m.attachment is null;
