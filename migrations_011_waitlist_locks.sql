-- 011: reviewer SHOULDs on 010. Per-swim advisory lock in the offer step, freed_at set fresh on every offer
-- (cleared when withdrawn), and claim maps only 23P01 / 53400 (hold limit) to 'taken'; other errors are raised.
-- The 30-minute window is unchanged (Damon deciding).
create or replace function private.waitlist_advance(p_swim uuid) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare w record; n int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('waitlist:' || p_swim::text));  -- serialise offers per swim (tick vs release trigger)
  update waitlist set status = 'passed' where swim_id = p_swim and status = 'notified' and offer_expires_at < now();
  update waitlist set status = 'waiting', offer_expires_at = null, notified_at = null, freed_at = null
   where swim_id = p_swim and status = 'notified' and not private.stay_free(swim_id, nights);
  for w in select * from waitlist where swim_id = p_swim and status = 'waiting' order by created_at, id loop
    -- someone earlier with an overlapping stay already holds the offer: wait your turn
    continue when exists (select 1 from waitlist o where o.swim_id = p_swim and o.status = 'notified' and o.nights && w.nights);
    continue when not private.stay_free(p_swim, w.nights);
    update waitlist set status = 'notified', notified_at = now(), offer_expires_at = now() + interval '30 minutes',
           freed_at = now() where id = w.id;
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.claim_waitlist(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare w waitlist; h holds;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '28000'; end if;
  select * into w from waitlist where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'waitlist entry not found' using errcode = 'P0002'; end if;
  if w.status <> 'notified' or w.offer_expires_at < now() then
    return jsonb_build_object('ok', false, 'reason', case when w.status = 'passed' or w.offer_expires_at < now() then 'expired' else 'not_your_turn' end); end if;
  begin
    h := public.create_hold(w.swim_id, lower(w.nights), upper(w.nights), 10);
  exception when exclusion_violation or sqlstate '53400' then  -- swim taken / hold limit; anything else is re-raised
    update waitlist set status = 'waiting', offer_expires_at = null, notified_at = null, missed_at = now(), freed_at = null where id = p_id;
    return jsonb_build_object('ok', false, 'reason', 'taken');
  end;
  update waitlist set status = 'claimed' where id = p_id;
  return jsonb_build_object('ok', true, 'hold_id', h.id);
end $$;
