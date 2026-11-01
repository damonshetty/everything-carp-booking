-- 014: Damon's decision — venue staff can override a live waitlist offer.
-- When staff (or the service/owner role) insert a venue block overlapping an offer's system hold, the offer hold is
-- released first, the offer withdrawn, and the angler stays waiting at the same place (created_at unchanged).
-- Anglers still cannot override: they cannot insert blocks (RLS), and create_hold still hits holds_no_overlap.

alter table public.waitlist add column if not exists cancel_reason text check (cancel_reason in ('venue_closed'));

create or replace function private.venue_block_overrides_offer() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare w record;
begin
  if new.kind not in ('venue_block','manual') or new.status <> 'active' then return new; end if;
  if not (private.is_venue_staff(new.venue_id) or auth.uid() is null) then  -- staff, or server-side (service role / owner, no angler)
    return new; end if;  -- not staff: normal overlap rule applies
  perform pg_advisory_xact_lock(hashtext('waitlist:' || new.swim_id::text));
  for w in select wl.id, wl.offer_hold_id from waitlist wl join holds h on h.id = wl.offer_hold_id
            where wl.status = 'notified' and h.status = 'active' and h.kind = 'waitlist_offer'
              and h.swim_id = new.swim_id and h.nights && new.nights loop
    update holds set status = 'released' where id = w.offer_hold_id;
    update waitlist set status = 'waiting', offer_expires_at = null, notified_at = null, freed_at = null,
           offer_hold_id = null, cancel_reason = 'venue_closed' where id = w.id;
  end loop;
  return new;
end $$;
drop trigger if exists holds_block_overrides_offer on public.holds;
create trigger holds_block_overrides_offer before insert on public.holds
  for each row execute function private.venue_block_overrides_offer();
revoke all on function private.venue_block_overrides_offer() from public, anon, authenticated;

-- a new offer clears the venue-closed note
create or replace function private.waitlist_clear_reason() returns trigger language plpgsql as $$
begin if new.status = 'notified' and old.status <> 'notified' then new.cancel_reason := null; end if; return new; end $$;
drop trigger if exists waitlist_clear_reason on public.waitlist;
create trigger waitlist_clear_reason before update of status on public.waitlist for each row execute function private.waitlist_clear_reason();

drop function if exists public.my_waitlist();
create function public.my_waitlist() returns table (id uuid, status text, nights daterange, swim_name text, venue_name text, venue_slug text,
  queue_pos int, offer_expires_at timestamptz, freed_at timestamptz, missed_at timestamptz, cancel_reason text)
language sql stable security definer set search_path = public as $$
  select w.id, w.status, w.nights, s.name, v.name, v.slug,
         (select count(*)::int + 1 from waitlist o where o.swim_id = w.swim_id and o.status in ('waiting','notified') and o.nights && w.nights
            and (o.created_at, o.id) < (w.created_at, w.id)),
         w.offer_expires_at, w.freed_at, w.missed_at, w.cancel_reason
    from waitlist w join swims s on s.id = w.swim_id join venues v on v.id = w.venue_id
   where w.user_id = auth.uid() and w.status in ('waiting','notified','passed') and upper(w.nights) > current_date
   order by w.created_at; $$;
revoke all on function public.my_waitlist() from public, anon;
grant execute on function public.my_waitlist() to authenticated;
