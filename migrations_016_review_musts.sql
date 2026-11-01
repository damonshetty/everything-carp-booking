-- 016: reviewer MUSTs/SHOULDs on da86391 (test copy). Damon's decisions (offer hold 08:33, venue override + reopen priority 09:03-09:04) unchanged.
-- M1 claim takes the per-swim advisory lock BEFORE locking the waitlist row (same order as advance / override) and returns 'venue_closed'.
-- M2 blocks: venue_id is always taken from the swim, and the insert policy requires the swim to be at the staff member's venue.
-- S1 staff (direct API) may only set status='released' on their venue's venue_block/manual holds; nothing else changes.
-- S2 "server" = service_role JWT, or a direct owner connection with no JWT; not just "no signed-in user".
-- S3 reopen priority only applies while the cancelling block exists and for nights overlapping it; cleared otherwise.
-- S4 deleting a block re-offers at once (deferred AFTER DELETE trigger), same as releasing it.

alter table public.waitlist add column if not exists cancel_block_id uuid references public.holds on delete set null;

create or replace function private.is_server() returns boolean language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb->>'role', '') = 'service_role'
      or (nullif(current_setting('request.jwt.claims', true), '') is null and session_user in ('postgres','supabase_admin')); $$;

-- M2: venue always comes from the swim (runs first: trigger names fire alphabetically)
create or replace function private.holds_set_venue() returns trigger language plpgsql security definer set search_path = public as $$
begin
  select venue_id into new.venue_id from swims where id = new.swim_id;
  if new.venue_id is null then raise exception 'swim not found' using errcode = 'P0002'; end if;
  return new;
end $$;
drop trigger if exists holds_aa_set_venue on public.holds;
create trigger holds_aa_set_venue before insert or update of swim_id, venue_id on public.holds for each row execute function private.holds_set_venue();

drop policy if exists holds_staff_block on public.holds;
create policy holds_staff_block on public.holds for insert to authenticated
  with check (kind in ('venue_block','manual') and private.is_venue_staff(venue_id)
              and exists (select 1 from public.swims s where s.id = swim_id and s.venue_id = holds.venue_id));

-- S1: staff updates limited to releasing their venue's blocks
drop policy if exists holds_staff_update on public.holds;
create policy holds_staff_update on public.holds for update to authenticated
  using (private.is_venue_staff(venue_id) and kind in ('venue_block','manual'))
  with check (private.is_venue_staff(venue_id) and kind in ('venue_block','manual') and status = 'released');
create or replace function private.holds_staff_update_guard() returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' and (new.swim_id, new.venue_id, new.nights, new.kind, new.user_id, new.expires_at, new.group_id)
       is distinct from (old.swim_id, old.venue_id, old.nights, old.kind, old.user_id, old.expires_at, old.group_id) then
    raise exception 'staff may only release a block' using errcode = '42501'; end if;
  return new;
end $$;
drop trigger if exists holds_staff_update_guard on public.holds;
create trigger holds_staff_update_guard before update on public.holds for each row execute function private.holds_staff_update_guard();

-- 014 override, now with is_server() and the venue derived from the swim (holds_aa_set_venue ran first)
create or replace function private.venue_block_overrides_offer() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare w record;
begin
  if new.kind not in ('venue_block','manual') or new.status <> 'active' then return new; end if;
  if not exists (select 1 from swims where id = new.swim_id and venue_id = new.venue_id) then return new; end if;
  if not (private.is_venue_staff(new.venue_id) or private.is_server()) then return new; end if;  -- not staff: normal overlap rule applies
  perform pg_advisory_xact_lock(hashtext('waitlist:' || new.swim_id::text));
  for w in select wl.id, wl.offer_hold_id from waitlist wl join holds h on h.id = wl.offer_hold_id
            where wl.status = 'notified' and h.status = 'active' and h.kind = 'waitlist_offer'
              and h.swim_id = new.swim_id and h.nights && new.nights loop
    update holds set status = 'released' where id = w.offer_hold_id;
    update waitlist set status = 'waiting', offer_expires_at = null, notified_at = null, freed_at = null,
           offer_hold_id = null, cancel_reason = 'venue_closed', cancel_block_id = new.id where id = w.id;
  end loop;
  return new;
end $$;

-- the offer trigger cleared cancel_reason on a new offer; clear the block link too
create or replace function private.waitlist_clear_reason() returns trigger language plpgsql as $$
begin if new.status = 'notified' and old.status <> 'notified' then new.cancel_reason := null; new.cancel_block_id := null; end if; return new; end $$;

-- S3: priority only while reopening the block that cancelled them, for overlapping nights
create or replace function private.waitlist_reopen_priority(p_reason text, p_block uuid, p_nights daterange) returns boolean
language sql stable security definer set search_path = public as $$
  select p_reason = 'venue_closed' and exists (select 1 from holds b where b.id = p_block and b.nights && p_nights); $$;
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
            order by private.waitlist_reopen_priority(cancel_reason, cancel_block_id, nights) desc, created_at, id loop  -- venue-cancelled angler first, only for the reopened block's dates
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
  -- priority is only for the reopening of the block that cancelled them: once that block is gone and they were not re-offered, drop it
  update waitlist set cancel_reason = null, cancel_block_id = null
   where swim_id = p_swim and status = 'waiting' and cancel_reason = 'venue_closed'
     and not exists (select 1 from holds b where b.id = cancel_block_id and b.status = 'active');
  return n;
end $$;

-- S4: deleting a block (or any hold) re-offers straight away, like releasing it
create or replace function private.waitlist_on_delete() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if old.status in ('active','converted') and exists (select 1 from waitlist where swim_id = old.swim_id and status = 'waiting') then
    perform private.waitlist_advance(old.swim_id); end if;
  return null;
end $$;
drop trigger if exists holds_waitlist_delete on public.holds;
create constraint trigger holds_waitlist_delete after delete on public.holds deferrable initially deferred
  for each row execute function private.waitlist_on_delete();

-- M1: lock order = swim advisory lock, then the waitlist row
create or replace function public.claim_waitlist(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare w waitlist; h holds; v_swim uuid;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '28000'; end if;
  select swim_id into v_swim from waitlist where id = p_id and user_id = auth.uid();
  if v_swim is null then raise exception 'waitlist entry not found' using errcode = 'P0002'; end if;
  perform pg_advisory_xact_lock(hashtext('waitlist:' || v_swim::text));
  select * into w from waitlist where id = p_id and user_id = auth.uid() for update;
  if w.status = 'waiting' and w.cancel_reason = 'venue_closed' then return jsonb_build_object('ok', false, 'reason', 'venue_closed'); end if;
  if w.status <> 'notified' or w.offer_expires_at < now() then
    return jsonb_build_object('ok', false, 'reason', case when w.status = 'passed' or w.offer_expires_at < now() then 'expired' else 'not_your_turn' end); end if;
  update holds set status = 'released' where user_id = auth.uid() and status = 'active' and kind = 'angler';
  update holds set kind = 'angler', expires_at = now() + interval '10 minutes'
   where id = w.offer_hold_id and status = 'active' and kind = 'waitlist_offer' and user_id = auth.uid() returning * into h;
  if h.id is null then  -- no offer hold (legacy offer): fall back to a normal hold
    begin
      h := public.create_hold(w.swim_id, lower(w.nights), upper(w.nights), 10);
    exception when exclusion_violation or sqlstate '53400' then
      update waitlist set status = 'waiting', offer_expires_at = null, notified_at = null, missed_at = now(), freed_at = null, offer_hold_id = null where id = p_id;
      return jsonb_build_object('ok', false, 'reason', 'taken');
    end;
  end if;
  update waitlist set status = 'claimed', offer_hold_id = null where id = p_id;
  return jsonb_build_object('ok', true, 'hold_id', h.id);
end $$;

revoke all on function private.is_server(), private.holds_set_venue(), private.waitlist_reopen_priority(text,uuid,daterange), private.waitlist_on_delete(), private.waitlist_advance(uuid) from public, anon, authenticated;
grant execute on function public.claim_waitlist(uuid) to authenticated;
