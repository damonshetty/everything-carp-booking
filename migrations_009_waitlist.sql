-- 009: waitlist for booked/held swims. "Tell me if Swim 4 frees up". First angler to tap claim gets a normal 10-min hold;
-- the race is settled by the existing holds_no_overlap exclusion constraint, so double-booking stays impossible.
create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  swim_id uuid not null references public.swims on delete cascade,
  venue_id bigint not null references public.venues on delete cascade,
  nights daterange not null check (not isempty(nights)),
  status text not null default 'waiting' check (status in ('waiting','notified','claimed','left')),
  notified_at timestamptz, created_at timestamptz not null default now()
);
create unique index if not exists waitlist_one_per_stay on public.waitlist (user_id, swim_id, nights) where status in ('waiting','notified');
create index if not exists waitlist_swim_open on public.waitlist using gist (swim_id, nights) where status = 'waiting';
create index if not exists waitlist_user on public.waitlist (user_id);
alter table public.waitlist enable row level security;
drop policy if exists waitlist_own on public.waitlist;
create policy waitlist_own on public.waitlist for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.waitlist from anon; grant select on public.waitlist to authenticated;

create or replace function public.join_waitlist(p_swim_id uuid, p_arrive date, p_depart date) returns public.waitlist
language plpgsql security definer set search_path = public, extensions as $$
declare s swims; w waitlist; r daterange;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '28000'; end if;
  if p_depart <= p_arrive or p_arrive < current_date then raise exception 'bad dates' using errcode = '22023'; end if;
  r := daterange(p_arrive, p_depart, '[)');
  select * into s from swims where id = p_swim_id and is_open; if not found then raise exception 'swim not available' using errcode = 'P0002'; end if;
  if not exists (select 1 from swim_availability a where a.swim_id = p_swim_id and a.nights && r) then
    raise exception 'swim is free for those dates, book it now' using errcode = 'P0001'; end if;
  if (select count(*) from waitlist where user_id = auth.uid() and status in ('waiting','notified')) >= 10 then
    raise exception 'waitlist limit reached (10)' using errcode = '53400'; end if;
  select * into w from waitlist where user_id = auth.uid() and swim_id = p_swim_id and nights = r and status in ('waiting','notified');
  if found then return w; end if;
  insert into waitlist (user_id, swim_id, venue_id, nights) values (auth.uid(), p_swim_id, s.venue_id, r) returning * into w;
  return w;
end $$;

create or replace function public.leave_waitlist(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update waitlist set status = 'left' where id = p_id and user_id = auth.uid() and status in ('waiting','notified'); $$;

-- When a hold/booking ends, flag waiting anglers whose whole stay is now clear.
create or replace function private.waitlist_on_release() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if old.status in ('active','converted') and new.status not in ('active','converted') then
    update waitlist w set status = 'notified', notified_at = now()
     where w.status = 'waiting' and w.swim_id = new.swim_id and w.nights && new.nights
       and not exists (select 1 from holds h where h.swim_id = w.swim_id and h.status in ('active','converted') and h.nights && w.nights and h.id <> new.id);
  end if; return new;
end $$;
drop trigger if exists holds_waitlist on public.holds;
create trigger holds_waitlist after update of status on public.holds for each row execute function private.waitlist_on_release();

-- First to tap wins: tries a normal 10-minute hold. Loser gets 23P01 and stays notified (can rejoin).
create or replace function public.claim_waitlist(p_id uuid) returns public.holds
language plpgsql security definer set search_path = public, extensions as $$
declare w waitlist; h holds;
begin
  select * into w from waitlist where id = p_id and user_id = auth.uid() and status in ('waiting','notified') for update;
  if not found then raise exception 'waitlist entry not found' using errcode = 'P0002'; end if;
  h := public.create_hold(w.swim_id, lower(w.nights), upper(w.nights), 10);
  update waitlist set status = 'claimed' where id = p_id;
  return h;
end $$;

revoke all on function public.join_waitlist(uuid,date,date), public.leave_waitlist(uuid), public.claim_waitlist(uuid) from public, anon;
grant execute on function public.join_waitlist(uuid,date,date), public.leave_waitlist(uuid), public.claim_waitlist(uuid) to authenticated;
revoke all on function private.waitlist_on_release() from public, anon, authenticated;
