-- 035 (TEST): Damon's rule. Never show club volunteers' personal names or mobiles. Only a number the venue publishes as a
-- business/booking contact (contact_phone_is_business = true) may appear in reminders, arrival info, .ics or any contact surface.
-- Club waters (members only) say "Contact the club through its website". Unflagged/unsure = not shown (default false).
-- Arrival location uses ONLY venues.postcode (never gate/secretary/home postcodes held in data). UID domain stays .invalid.
alter table public.venues add column if not exists contact_phone_is_business boolean not null default false;
comment on column public.venues.contact_phone_is_business is 'True only when phone_display is the venue''s published business/booking number. Default false: not shown.';

create or replace function private.public_contact(v public.venues) returns text language sql stable as $$
  select case when v.booking_mode = 'members_only' then 'Contact the club through its website' || coalesce(': ' || case when v.data->>'url' ~ '^https?://' then v.data->>'url' end, '')
              when v.contact_phone_is_business and nullif(trim(v.phone_display), '') is not null then trim(v.phone_display) end $$;
create or replace function private.directions_url(v public.venues) returns text language sql stable as $$
  select case when nullif(trim(v.postcode), '') is not null and v.postcode !~* 'example' then 'https://www.google.com/maps/dir/?api=1&destination=' || replace(trim(v.postcode), ' ', '%20')
              when v.lat is not null and v.lng is not null then 'https://www.google.com/maps/dir/?api=1&destination=' || v.lat || ',' || v.lng end $$;

-- TEST data: the fake 01632 numbers on the bookable test venues are their booking lines; Reed Lakes is a club water; Kingfisher stays unflagged.
update public.venues set contact_phone_is_business = true where is_test and id in (900001, 900002, 900004);
update public.venues set postcode = case id when 900001 then 'TE5 7AA' when 900002 then 'TE5 8BB' when 900003 then 'TE5 9CC' when 900004 then 'TE6 1DD' end where is_test and id in (900001, 900002, 900003, 900004);
update public.venues set data = coalesce(data, '{}'::jsonb) || '{"url": "https://reed-lakes-club.example.invalid/"}' where is_test and id = 900003;

-- Mirrors shared/src/ics.ts (bookingIcs) for the outbox copy.
create or replace function private.booking_ics(p_booking uuid) returns text language plpgsql stable security definer set search_path = 'public' as $$
declare b bookings; v venues; sw text; af text; lb text; descr text; ls text[];
begin
  select * into b from bookings where id = p_booking; select * into v from venues where id = b.venue_id; select name into sw from swims where id = b.swim_id;
  af := coalesce(nullif(v.data->>'arrive_from', ''), '12:00'); lb := coalesce(nullif(v.data->>'leave_by', ''), '11:00');
  descr := concat_ws(E'\n', 'Booking ' || b.ref || ' · ' || coalesce(sw, 'Swim'), 'Arrive from ' || af || ', leave by ' || lb,
    case when private.public_contact(v) is not null then 'Contact: ' || private.public_contact(v) end,
    case when private.directions_url(v) is not null then 'Directions: ' || private.directions_url(v) end, 'Everything Carp (test build)');
  ls := array['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Everything Carp//Booking//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH',
    'BEGIN:VTIMEZONE','TZID:Europe/London','BEGIN:DAYLIGHT','TZOFFSETFROM:+0000','TZOFFSETTO:+0100','TZNAME:BST','DTSTART:19700329T010000','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU','END:DAYLIGHT',
    'BEGIN:STANDARD','TZOFFSETFROM:+0100','TZOFFSETTO:+0000','TZNAME:GMT','DTSTART:19701025T020000','RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU','END:STANDARD','END:VTIMEZONE',
    'BEGIN:VEVENT', 'UID:' || b.id || '@booking.everythingcarp.invalid', 'DTSTAMP:' || to_char(now() at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"'),
    'DTSTART;TZID=Europe/London:' || to_char(lower(b.nights), 'YYYYMMDD') || 'T' || private.ics_hhmm(af) || '00',
    'DTEND;TZID=Europe/London:' || to_char(upper(b.nights), 'YYYYMMDD') || 'T' || private.ics_hhmm(lb) || '00',
    'SUMMARY:' || private.ics_esc('Fishing: ' || v.name || ' (' || coalesce(sw, 'Swim') || ')'),
    'LOCATION:' || private.ics_esc(concat_ws(', ', v.name, nullif(trim(v.postcode), ''))),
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
  contact := private.public_contact(v);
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
      coalesce(case when v.booking_mode = 'members_only' then contact else 'Venue contact: ' || contact || '.' end, 'Venue contact: see the venue page.') || E'\n' || 'Ref ' || new.ref || '.',
      greatest(now(), ((a::timestamp + case when af ~ '^\d{1,2}:\d{2}$' then af::time else time '12:00' end) at time zone 'Europe/London') - interval '24 hours')) on conflict do nothing;
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    update message_outbox set void = true where booking_id = new.id and kind = 'reminder';
    insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body) values (new.id, new.venue_id, new.user_id, 'cancellation',
      'Booking cancelled: ' || v.name || ' (' || new.ref || ')', 'Your booking for ' || sw || ', ' || dt || ' is cancelled.') on conflict do nothing;
  end if;
  return null;
end $$;


-- Re-write unsent TEST reminders + .ics so stored copies follow the rule.
update public.message_outbox m set attachment = private.booking_ics(b.id) from public.bookings b join public.venues v on v.id = b.venue_id
  where m.booking_id = b.id and m.kind = 'confirmation' and v.is_test and m.sent_at is null;
update public.message_outbox m set body = regexp_replace(m.body, 'Venue contact: [^\n]*', coalesce(case when v.booking_mode = 'members_only' then private.public_contact(v) else 'Venue contact: ' || private.public_contact(v) || '.' end, 'Venue contact: see the venue page.'))
  from public.venues v where v.id = m.venue_id and v.is_test and m.kind = 'reminder' and m.sent_at is null and m.body like '%Venue contact:%';
