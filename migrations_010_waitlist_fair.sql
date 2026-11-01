-- 010: fair waitlist. Offers go out in joining order (created_at). The front angler gets an exclusive 30-minute window;
-- if they don't claim, it passes to the next. Offers are only made when the stay is really free (no live hold, booking or venue block),
-- stale offers are cleared every minute, and a missed claim says "Someone else got there first".
alter table public.waitlist add column if not exists offer_expires_at timestamptz, add column if not exists freed_at timestamptz, add column if not exists missed_at timestamptz;
alter table public.waitlist drop constraint if exists waitlist_status_check;
alter table public.waitlist add constraint waitlist_status_check check (status in ('waiting','notified','claimed','left','passed'));
create index if not exists waitlist_queue on public.waitlist (swim_id, created_at) where status in ('waiting','notified');

create or replace function private.stay_free(p_swim uuid, r daterange) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from swims where id = p_swim and is_open)
     and not exists (select 1 from swim_availability a where a.swim_id = p_swim and a.nights && r
                     and not (a.state = 'held' and a.expires_at is not null and a.expires_at < now())); $$;

-- One pass for a swim: drop expired offers (turn passes), withdraw offers whose stay got taken, then offer to the front waiter(s).
create or replace function private.waitlist_advance(p_swim uuid) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare w record; n int := 0;
begin
  update waitlist set status = 'passed' where swim_id = p_swim and status = 'notified' and offer_expires_at < now();
  update waitlist set status = 'waiting', offer_expires_at = null, notified_at = null
   where swim_id = p_swim and status = 'notified' and not private.stay_free(swim_id, nights);
  for w in select * from waitlist where swim_id = p_swim and status = 'waiting' order by created_at, id loop
    -- someone earlier with an overlapping stay already holds the offer: wait your turn
    continue when exists (select 1 from waitlist o where o.swim_id = p_swim and o.status = 'notified' and o.nights && w.nights);
    continue when not private.stay_free(p_swim, w.nights);
    update waitlist set status = 'notified', notified_at = now(), offer_expires_at = now() + interval '30 minutes',
           freed_at = coalesce(freed_at, now()) where id = w.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Runs at commit (deferred), so a hold that create_hold expires and then replaces in the same transaction never triggers an offer.
create or replace function private.waitlist_on_release() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if old.status in ('active','converted') and new.status not in ('active','converted')
     and exists (select 1 from waitlist where swim_id = new.swim_id and status = 'waiting') then
    perform private.waitlist_advance(new.swim_id);
  end if; return null;
end $$;
drop trigger if exists holds_waitlist on public.holds;
create constraint trigger holds_waitlist after update of status on public.holds deferrable initially deferred
  for each row execute function private.waitlist_on_release();

create or replace function private.waitlist_tick() returns int
language plpgsql security definer set search_path = public as $$
declare s uuid; n int := 0;
begin for s in select distinct swim_id from waitlist where status in ('waiting','notified') loop n := n + private.waitlist_advance(s); end loop; return n; end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'waitlist-tick';
    perform cron.schedule('waitlist-tick', '* * * * *', 'select private.waitlist_tick()');
  end if; end $$;

-- Claim: only the angler whose turn it is, inside their window. A miss returns a message instead of an error so the reset sticks.
drop function if exists public.claim_waitlist(uuid);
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
  exception when others then
    update waitlist set status = 'waiting', offer_expires_at = null, notified_at = null, missed_at = now() where id = p_id;
    return jsonb_build_object('ok', false, 'reason', 'taken');
  end;
  update waitlist set status = 'claimed' where id = p_id;
  return jsonb_build_object('ok', true, 'hold_id', h.id);
end $$;

-- My entries with queue position (counts only, never other anglers' details).
create or replace function public.my_waitlist() returns table (id uuid, status text, nights daterange, swim_name text, venue_name text, venue_slug text,
  queue_pos int, offer_expires_at timestamptz, freed_at timestamptz, missed_at timestamptz)
language sql stable security definer set search_path = public as $$
  select w.id, w.status, w.nights, s.name, v.name, v.slug,
         (select count(*)::int + 1 from waitlist o where o.swim_id = w.swim_id and o.status in ('waiting','notified') and o.nights && w.nights
            and (o.created_at, o.id) < (w.created_at, w.id)),
         w.offer_expires_at, w.freed_at, w.missed_at
    from waitlist w join swims s on s.id = w.swim_id join venues v on v.id = w.venue_id
   where w.user_id = auth.uid() and w.status in ('waiting','notified','passed') and upper(w.nights) > current_date
   order by w.created_at; $$;

revoke all on function public.claim_waitlist(uuid), public.my_waitlist() from public, anon;
grant execute on function public.claim_waitlist(uuid), public.my_waitlist() to authenticated;
revoke all on function private.stay_free(uuid,daterange), private.waitlist_advance(uuid), private.waitlist_tick(), private.waitlist_on_release() from public, anon, authenticated;
