-- Everything Carp booking v1 schema (Supabase Postgres 15+). DRAFT: not applied anywhere.
-- Venue directory data is a read-only cache synced from WordPress ec/v1 (never geodir/v2).
-- Money in pence. Dates: a stay of nights [arrive, depart) as daterange; depart night not included,
-- so a booking leaving on the 8th and another arriving on the 8th do not overlap.
create extension if not exists btree_gist with schema extensions;
create extension if not exists pgcrypto with schema extensions;
-- private schema (not exposed via the Data API) for security-definer helpers
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, anon;

-- ---------- Directory cache (written only by the sync job, service role) ----------
create table public.venues (
  id            bigint primary key,            -- WordPress post_id
  slug          text unique not null,
  name          text not null,
  lat double precision, lng double precision,
  town text, county text, nation text, postcode text,
  data          jsonb not null default '{}',   -- allowlisted ec/v1 public record
  status_badge  text,
  commercial_first_rank smallint,
  wp_modified   timestamptz,
  synced_at     timestamptz not null default now(),
  bookable      boolean not null default false, -- set by us when venue onboards
  deposit_percent smallint check (deposit_percent between 1 and 100), -- null = full payment
  cancel_free_days smallint not null default 7,
  cancel_after text not null default 'deposit_kept' check (cancel_after in ('deposit_kept','no_refund','full_refund'))
);

-- Private per-venue payment settings (no public policy; staff read own)
create table public.venue_payouts (
  venue_id bigint primary key references public.venues on delete cascade,
  stripe_account_id text,                       -- Stripe Connect acct_
  charges_enabled boolean not null default false
);

create table public.venue_staff (
  venue_id bigint references public.venues on delete cascade,
  user_id  uuid not null references auth.users on delete cascade,
  role     text not null default 'staff' check (role in ('owner','staff')),
  primary key (venue_id, user_id)
);

create table public.lakes (
  id uuid primary key default gen_random_uuid(),
  venue_id bigint not null references public.venues on delete cascade,
  name text not null
);

create table public.swims (
  id uuid primary key default gen_random_uuid(),
  lake_id uuid not null references public.lakes on delete cascade,
  venue_id bigint not null references public.venues on delete cascade,
  name text not null,
  capacity smallint not null default 1 check (capacity > 0),
  is_open boolean not null default true
);

create table public.prices (
  id uuid primary key default gen_random_uuid(),
  venue_id bigint not null references public.venues on delete cascade,
  swim_id uuid references public.swims on delete cascade,  -- null = venue-wide
  kind text not null check (kind in ('night','day','guest')),
  amount_pence integer not null check (amount_pence > 0)   -- £0 is never a price
);

create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  display_name text, phone text, created_at timestamptz not null default now()
);

-- ---------- Holds: the single source of occupancy ----------
-- angler checkout holds (active, expire), venue blocks, and every booking (status 'converted').
create table public.holds (
  id uuid primary key default gen_random_uuid(),
  swim_id uuid not null references public.swims on delete cascade,
  venue_id bigint not null references public.venues on delete cascade,
  nights daterange not null check (not isempty(nights) and lower_inc(nights) and not upper_inc(nights)),
  kind text not null default 'angler' check (kind in ('angler','venue_block','manual')),
  user_id uuid references auth.users on delete set null,
  status text not null default 'active' check (status in ('active','converted','released','expired')),
  expires_at timestamptz,                  -- null for converted/blocks
  created_at timestamptz not null default now(),
  constraint holds_no_overlap exclude using gist (swim_id with =, nights with &&)
    where (status in ('active','converted'))
);
create index on public.holds (expires_at) where status = 'active';

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  ref text unique not null default ('EC-' || upper(substr(md5(gen_random_uuid()::text),1,6))),
  hold_id uuid unique not null references public.holds,
  swim_id uuid not null references public.swims,
  venue_id bigint not null references public.venues,
  user_id uuid references auth.users on delete set null,  -- null for phone/cash bookings
  source text not null default 'online' check (source in ('online','phone','cash')),
  nights daterange not null,
  anglers smallint not null default 1, guests smallint not null default 0,
  total_pence integer not null check (total_pence >= 0),
  paid_now_pence integer not null default 0,
  booking_fee_pence integer not null default 0 check (booking_fee_pence = 0), -- no angler fees
  status text not null default 'confirmed' check (status in ('confirmed','cancelled','completed')),
  stripe_payment_intent text unique,
  customer_name text,
  created_at timestamptz not null default now(),
  -- belt and braces: a second exclusion on bookings themselves
  constraint bookings_no_overlap exclude using gist (swim_id with =, nights with &&)
    where (status = 'confirmed')
);

create table public.payment_events (
  stripe_event_id text primary key, type text not null, payload jsonb not null,
  received_at timestamptz not null default now()
);

-- ---------- Public availability feed for Realtime (no personal data) ----------
create table public.swim_availability (
  hold_id uuid primary key references public.holds on delete cascade,
  swim_id uuid not null, venue_id bigint not null,
  nights daterange not null,
  state text not null check (state in ('held','booked','blocked')),
  expires_at timestamptz
);
create index on public.swim_availability (venue_id);
alter table public.swim_availability replica identity full; -- DELETE events carry venue_id for filters

create or replace function private.sync_swim_availability() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.status in ('active','converted') then
    insert into swim_availability (hold_id, swim_id, venue_id, nights, state, expires_at)
    values (new.id, new.swim_id, new.venue_id, new.nights,
            case when new.kind <> 'angler' and new.status='active' then 'blocked'
                 when new.status='converted' then 'booked' else 'held' end,
            case when new.status='active' then new.expires_at end)
    on conflict (hold_id) do update set state = excluded.state, expires_at = excluded.expires_at, nights = excluded.nights;
  else
    delete from swim_availability where hold_id = new.id;
  end if;
  return new;
end $$;
create trigger holds_availability after insert or update on public.holds
  for each row execute function private.sync_swim_availability();

-- ---------- RPC: create a hold atomically ----------
create or replace function public.create_hold(p_swim_id uuid, p_arrive date, p_depart date, p_minutes int default 10)
returns public.holds
language plpgsql security definer set search_path = public, extensions as $$
declare s swims; h holds; r daterange;
begin
  if auth.uid() is null then raise exception 'sign in required' using errcode = '28000'; end if;
  if p_depart <= p_arrive then raise exception 'depart must be after arrive' using errcode = '22023'; end if;
  if p_arrive < current_date then raise exception 'arrival in the past' using errcode = '22023'; end if;
  if p_minutes not between 1 and 20 then raise exception 'bad hold length' using errcode = '22023'; end if;
  r := daterange(p_arrive, p_depart, '[)');
  select * into s from swims where id = p_swim_id and is_open for share;
  if not found then raise exception 'swim not available' using errcode = 'P0002'; end if;
  if not exists (select 1 from venues where id = s.venue_id and bookable) then
    raise exception 'venue not bookable online' using errcode = 'P0001'; end if;
  -- one active hold per angler
  update holds set status = 'released' where user_id = auth.uid() and status = 'active';
  -- expire stale holds that would block this range (cleanup job also does this)
  update holds set status = 'expired'
   where swim_id = p_swim_id and status = 'active' and expires_at < now() and nights && r;
  insert into holds (swim_id, venue_id, nights, kind, user_id, status, expires_at)
  values (p_swim_id, s.venue_id, r, 'angler', auth.uid(), 'active', now() + make_interval(mins => p_minutes))
  returning * into h;
  return h;
exception when exclusion_violation then
  raise exception 'swim already held or booked for those nights' using errcode = '23P01';
end $$;

-- Convert a paid hold into a booking. Called from the Stripe webhook handler (service role) only.
create or replace function private.confirm_booking(p_hold_id uuid, p_total int, p_paid int, p_pi text,
  p_anglers smallint default 1, p_guests smallint default 0)
returns public.bookings
language plpgsql security definer set search_path = public, extensions as $$
declare h holds; b bookings;
begin
  select * into h from holds where id = p_hold_id for update;
  if not found or h.status not in ('active','expired') then raise exception 'hold not usable'; end if;
  -- an expired hold can still be honoured if nobody took the swim since (exclusion re-checks)
  update holds set status = 'converted', expires_at = null where id = h.id;
  insert into bookings (hold_id, swim_id, venue_id, user_id, source, nights, anglers, guests, total_pence, paid_now_pence, stripe_payment_intent)
  values (h.id, h.swim_id, h.venue_id, h.user_id, 'online', h.nights, p_anglers, p_guests, p_total, p_paid, p_pi)
  returning * into b;
  return b;
end $$;

create or replace function public.cancel_booking(p_booking_id uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking_id for update;
  if not found then raise exception 'not found'; end if;
  if b.user_id is distinct from auth.uid() and not exists
     (select 1 from venue_staff where venue_id = b.venue_id and user_id = auth.uid()) then
    raise exception 'not allowed' using errcode = '42501'; end if;
  update bookings set status = 'cancelled' where id = b.id;
  update holds set status = 'released' where id = b.hold_id;
end $$;

-- ---------- Cleanup job: expire stale holds (pg_cron on Supabase, every minute) ----------
create or replace function private.expire_stale_holds() returns int
language sql security definer set search_path = public, extensions as $$
  with x as (update holds set status = 'expired' where status = 'active' and kind = 'angler' and expires_at < now() returning 1)
  select count(*)::int from x;
$$;
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('expire-stale-holds', '* * * * *', 'select private.expire_stale_holds()');
  end if;
end $$;

-- ---------- Row Level Security ----------
create or replace function private.is_venue_staff(v bigint) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from venue_staff where venue_id = v and user_id = auth.uid());
$$;

alter table public.venues enable row level security;
alter table public.venue_staff enable row level security;
alter table public.lakes enable row level security;
alter table public.swims enable row level security;
alter table public.prices enable row level security;
alter table public.profiles enable row level security;
alter table public.holds enable row level security;
alter table public.bookings enable row level security;
alter table public.payment_events enable row level security; -- no policies: service role only
alter table public.swim_availability enable row level security;

-- public read of directory + booking setup; writes only by staff (venues: sync/service role only)
create policy venues_read on public.venues for select using (true);
alter table public.venue_payouts enable row level security;
create policy payouts_staff on public.venue_payouts for select to authenticated using (private.is_venue_staff(venue_id));
create policy lakes_read on public.lakes for select using (true);
create policy lakes_staff on public.lakes for all to authenticated using (private.is_venue_staff(venue_id)) with check (private.is_venue_staff(venue_id));
create policy swims_read on public.swims for select using (true);
create policy swims_staff on public.swims for all to authenticated using (private.is_venue_staff(venue_id)) with check (private.is_venue_staff(venue_id));
create policy prices_read on public.prices for select using (true);
create policy prices_staff on public.prices for all to authenticated using (private.is_venue_staff(venue_id)) with check (private.is_venue_staff(venue_id));
create policy staff_self on public.venue_staff for select to authenticated using (user_id = auth.uid() or private.is_venue_staff(venue_id));
create policy profile_self on public.profiles for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- holds: anglers see own; staff see venue's; staff may insert venue blocks directly. Angler holds only via create_hold().
create policy holds_own on public.holds for select to authenticated using (user_id = auth.uid() or private.is_venue_staff(venue_id));
create policy holds_staff_block on public.holds for insert to authenticated
  with check (private.is_venue_staff(venue_id) and kind in ('venue_block','manual'));
create policy holds_staff_update on public.holds for update to authenticated using (private.is_venue_staff(venue_id)) with check (private.is_venue_staff(venue_id));
create policy bookings_own on public.bookings for select to authenticated using (user_id = auth.uid() or private.is_venue_staff(venue_id));
create policy bookings_staff_insert on public.bookings for insert to authenticated
  with check (private.is_venue_staff(venue_id) and source in ('phone','cash'));
-- availability: public, contains no personal data
create policy availability_read on public.swim_availability for select using (true);

revoke all on function private.confirm_booking(uuid,int,int,text,smallint,smallint) from public, anon, authenticated;
revoke all on function private.expire_stale_holds() from public, anon, authenticated;
revoke all on function public.create_hold(uuid,date,date,int) from public, anon;
revoke all on function public.cancel_booking(uuid) from public, anon;
revoke all on function private.sync_swim_availability() from public, anon, authenticated;
grant execute on function private.is_venue_staff(bigint) to authenticated;
revoke execute on function private.is_venue_staff(bigint) from public, anon;
grant execute on function public.create_hold(uuid,date,date,int) to authenticated;
grant execute on function public.cancel_booking(uuid) to authenticated;

-- ---------- Realtime ----------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.swim_availability;
  end if;
end $$;

-- ===== v1.1 advisor fixes (also applied as migration advisor_fixes) =====
-- Advisor fixes: initplan-friendly auth.uid(), one SELECT policy per table, FK indexes, explicit deny on payment_events
drop policy staff_self on public.venue_staff;
create policy staff_self on public.venue_staff for select to authenticated using (user_id = (select auth.uid()) or private.is_venue_staff(venue_id));
drop policy profile_self on public.profiles;
create policy profile_self on public.profiles for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy holds_own on public.holds;
create policy holds_own on public.holds for select to authenticated using (user_id = (select auth.uid()) or private.is_venue_staff(venue_id));
drop policy bookings_own on public.bookings;
create policy bookings_own on public.bookings for select to authenticated using (user_id = (select auth.uid()) or private.is_venue_staff(venue_id));
do $$ declare t text; begin
  foreach t in array array['lakes','swims','prices'] loop
    execute format('drop policy %1$s_staff on public.%1$s', t);
    execute format('create policy %1$s_staff_ins on public.%1$s for insert to authenticated with check (private.is_venue_staff(venue_id))', t);
    execute format('create policy %1$s_staff_upd on public.%1$s for update to authenticated using (private.is_venue_staff(venue_id)) with check (private.is_venue_staff(venue_id))', t);
    execute format('create policy %1$s_staff_del on public.%1$s for delete to authenticated using (private.is_venue_staff(venue_id))', t);
  end loop; end $$;
create policy payment_events_deny on public.payment_events for select using (false); -- service role only
create index if not exists bookings_user_id_idx on public.bookings (user_id);
create index if not exists bookings_venue_id_idx on public.bookings (venue_id);
create index if not exists holds_user_id_idx on public.holds (user_id);
create index if not exists holds_venue_id_idx on public.holds (venue_id);
create index if not exists lakes_venue_id_idx on public.lakes (venue_id);
create index if not exists prices_swim_id_idx on public.prices (swim_id);
create index if not exists prices_venue_id_idx on public.prices (venue_id);
create index if not exists swims_lake_id_idx on public.swims (lake_id);
create index if not exists swims_venue_id_idx on public.swims (venue_id);
create index if not exists venue_staff_user_id_idx on public.venue_staff (user_id);
