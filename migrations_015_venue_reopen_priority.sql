-- 015: Damon — when a venue block that cancelled an offer is removed, that same angler is offered first
-- (fresh 30-minute window) before anyone else in the queue. Same as 012's advance, only the queue order changes.
create or replace function private.waitlist_advance(p_swim uuid) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare w record; n int := 0; h uuid;
begin
  perform pg_advisory_xact_lock(hashtext('waitlist:' || p_swim::text));  -- serialise offers per swim (tick vs release trigger)
  -- expired offers: turn passes, system hold released
  for w in select * from waitlist where swim_id = p_swim and status = 'notified' and offer_expires_at < now() loop
    perform private.waitlist_release_offer(w.offer_hold_id);
    update waitlist set status = 'passed', offer_hold_id = null where id = w.id;
  end loop;
  -- withdrawn offers (venue blocked / swim closed): back to waiting, hold released
  for w in select * from waitlist where swim_id = p_swim and status = 'notified' and not private.stay_free(swim_id, nights, offer_hold_id) loop
    perform private.waitlist_release_offer(w.offer_hold_id);
    update waitlist set status = 'waiting', offer_expires_at = null, notified_at = null, freed_at = null, offer_hold_id = null where id = w.id;
  end loop;
  for w in select * from waitlist where swim_id = p_swim and status = 'waiting'
            order by (cancel_reason = 'venue_closed') is true desc, created_at, id loop  -- venue-cancelled angler gets the reopened dates first
    continue when exists (select 1 from waitlist o where o.swim_id = p_swim and o.status = 'notified' and o.nights && w.nights);
    continue when not private.stay_free(p_swim, w.nights);
    update holds set status = 'expired' where swim_id = p_swim and status = 'active' and expires_at < now() and nights && w.nights;
    begin
      insert into holds (swim_id, venue_id, nights, kind, user_id, status, expires_at)
      values (p_swim, w.venue_id, w.nights, 'waitlist_offer', w.user_id, 'active', now() + interval '30 minutes') returning id into h;
    exception when exclusion_violation then continue; end;
    update waitlist set status = 'notified', notified_at = now(), offer_expires_at = now() + interval '30 minutes',
           freed_at = now(), offer_hold_id = h where id = w.id;
    n := n + 1;
  end loop;
  return n;
end $$;
