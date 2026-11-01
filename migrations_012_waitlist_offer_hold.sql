-- 012: Damon's decision — during the 30-minute window the swim is truly held for the offered angler.
-- Each offer creates a system hold (kind 'waitlist_offer', owned by the offered angler, expires with the offer).
-- holds_no_overlap therefore refuses anyone else; swim_availability shows it as 'held' (so map + Realtime show Held).
-- Claim converts that hold in place into the angler's normal 10-minute hold; expiry / withdrawal releases it.

alter table public.holds drop constraint holds_kind_check;
alter table public.holds add constraint holds_kind_check check (kind in ('angler','venue_block','manual','waitlist_offer'));
alter table public.waitlist add column if not exists offer_hold_id uuid references public.holds on delete set null;

-- Offer holds show as Held (not Blocked)
create or replace function private.sync_swim_availability() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.status in ('active','converted') then
    insert into swim_availability (hold_id, swim_id, venue_id, nights, state, expires_at, group_id)
    values (new.id, new.swim_id, new.venue_id, new.nights,
            case when new.status='converted' then 'booked'
                 when new.kind in ('angler','waitlist_offer') then 'held' else 'blocked' end,
            case when new.status='active' then new.expires_at end, new.group_id)
    on conflict (hold_id) do update set state=excluded.state, expires_at=excluded.expires_at, nights=excluded.nights, group_id=excluded.group_id;
  else delete from swim_availability where hold_id = new.id; end if;
  return new;
end $$;

-- "One active hold per angler" must not silently drop a waitlist offer the angler holds on another swim.
do $$ declare f oid; d text; n text; begin
  for f in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace
            where s.nspname = 'public' and p.proname in ('create_hold','create_lake_hold') loop
    d := pg_get_functiondef(f); n := d;
    n := replace(n, 'where user_id = auth.uid() and status = ''active'';', 'where user_id = auth.uid() and status = ''active'' and kind = ''angler'';');
    n := replace(n, 'where user_id=(select auth.uid()) and status=''active'';', 'where user_id=(select auth.uid()) and status=''active'' and kind=''angler'';');
    if n = d then raise exception '012: release line not found in %', f::regprocedure; end if;
    execute n;
  end loop; end $$;

-- free = open and nothing overlapping, ignoring stale holds and (optionally) the caller's own offer hold
create or replace function private.stay_free(p_swim uuid, r daterange, p_ignore uuid default null) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from swims where id = p_swim and is_open)
     and not exists (select 1 from swim_availability a where a.swim_id = p_swim and a.nights && r
                     and a.hold_id is distinct from p_ignore
                     and not (a.state = 'held' and a.expires_at is not null and a.expires_at < now())); $$;

create or replace function private.waitlist_release_offer(p_hold uuid) returns void
language sql security definer set search_path = public as $$
  update holds set status = 'released' where id = p_hold and kind = 'waitlist_offer' and status = 'active'; $$;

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
  for w in select * from waitlist where swim_id = p_swim and status = 'waiting' order by created_at, id loop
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

create or replace function public.claim_waitlist(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare w waitlist; h holds;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '28000'; end if;
  select * into w from waitlist where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'waitlist entry not found' using errcode = 'P0002'; end if;
  if w.status <> 'notified' or w.offer_expires_at < now() then
    return jsonb_build_object('ok', false, 'reason', case when w.status = 'passed' or w.offer_expires_at < now() then 'expired' else 'not_your_turn' end); end if;
  perform pg_advisory_xact_lock(hashtext('waitlist:' || w.swim_id::text));
  -- one active angler hold per angler (as create_hold), then the offer hold becomes their normal 10-minute hold
  update holds set status = 'released' where user_id = auth.uid() and status = 'active' and kind = 'angler';
  update holds set kind = 'angler', expires_at = now() + interval '10 minutes'
   where id = w.offer_hold_id and status = 'active' and kind = 'waitlist_offer' and user_id = auth.uid() returning * into h;
  if h.id is null then  -- no offer hold (legacy offer): fall back to a normal hold
    begin
      h := public.create_hold(w.swim_id, lower(w.nights), upper(w.nights), 10);
    exception when exclusion_violation or sqlstate '53400' then  -- swim taken / hold limit; anything else is re-raised
      update waitlist set status = 'waiting', offer_expires_at = null, notified_at = null, missed_at = now(), freed_at = null, offer_hold_id = null where id = p_id;
      return jsonb_build_object('ok', false, 'reason', 'taken');
    end;
  end if;
  update waitlist set status = 'claimed', offer_hold_id = null where id = p_id;
  return jsonb_build_object('ok', true, 'hold_id', h.id);
end $$;

-- leaving during an offer releases the system hold (turn passes on at commit via the release trigger)
create or replace function public.leave_waitlist(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare w waitlist;
begin
  update waitlist set status = 'left' where id = p_id and user_id = auth.uid() and status in ('waiting','notified') returning * into w;
  if w.offer_hold_id is not null then perform private.waitlist_release_offer(w.offer_hold_id);
    update waitlist set offer_hold_id = null where id = p_id; end if;
end $$;
grant execute on function public.leave_waitlist(uuid) to authenticated;

revoke all on function private.stay_free(uuid,daterange,uuid), private.waitlist_release_offer(uuid), private.waitlist_advance(uuid) from public, anon, authenticated;
grant execute on function public.claim_waitlist(uuid) to authenticated;
