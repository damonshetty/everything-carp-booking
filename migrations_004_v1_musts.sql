-- v1 must-haves for the test build (competitors.md)
alter table public.venues add column if not exists booking_mode text not null default 'day_ticket' check (booking_mode in ('day_ticket','members_only'));
alter table public.venues add column if not exists phone_display text; -- public booking line (fake in test)
alter table public.lakes add column if not exists exclusive_allowed boolean not null default false;
alter table public.swims add column if not exists map_x numeric, add column if not exists map_y numeric, add column if not exists notes text;
alter table public.prices drop constraint if exists prices_kind_check;
alter table public.prices add constraint prices_kind_check check (kind in ('night','day','guest','junior'));
alter table public.holds add column if not exists group_id uuid;
create index if not exists holds_group_id_idx on public.holds (group_id);
alter table public.bookings add column if not exists party jsonb not null default '[]';
alter table public.bookings add column if not exists group_id uuid;
alter table public.bookings add column if not exists is_exclusive boolean not null default false;
alter table public.swim_availability add column if not exists group_id uuid;

-- Whole-lake exclusive: hold every swim on the lake atomically (all or nothing via exclusion constraint)
create or replace function public.create_lake_hold(p_lake_id uuid, p_arrive date, p_depart date, p_minutes int default 10)
returns setof public.holds language plpgsql security definer set search_path = public, extensions as $$
declare l lakes; r daterange; g uuid := gen_random_uuid();
begin
  if (select auth.uid()) is null then raise exception 'sign in required' using errcode='28000'; end if;
  if p_depart <= p_arrive or p_arrive < current_date then raise exception 'bad dates' using errcode='22023'; end if;
  select * into l from lakes where id = p_lake_id;
  if not found or not l.exclusive_allowed then raise exception 'lake not offered exclusive' using errcode='P0001'; end if;
  if not exists (select 1 from venues where id=l.venue_id and bookable) then raise exception 'venue not bookable online'; end if;
  r := daterange(p_arrive, p_depart, '[)');
  update holds set status='released' where user_id=(select auth.uid()) and status='active';
  update holds set status='expired' where status='active' and expires_at < now() and nights && r and swim_id in (select id from swims where lake_id=p_lake_id);
  return query insert into holds (swim_id, venue_id, nights, kind, user_id, status, expires_at, group_id)
    select s.id, s.venue_id, r, 'angler', (select auth.uid()), 'active', now()+make_interval(mins=>p_minutes), g
    from swims s where s.lake_id = p_lake_id and s.is_open returning *;
exception when exclusion_violation then
  raise exception 'one or more swims on this lake are already held or booked for those nights' using errcode='23P01';
end $$;
revoke all on function public.create_lake_hold(uuid,date,date,int) from public, anon;
grant execute on function public.create_lake_hold(uuid,date,date,int) to authenticated;

-- availability feed carries group_id
create or replace function private.sync_swim_availability() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if new.status in ('active','converted') then
    insert into swim_availability (hold_id, swim_id, venue_id, nights, state, expires_at, group_id)
    values (new.id, new.swim_id, new.venue_id, new.nights,
            case when new.kind <> 'angler' and new.status='active' then 'blocked' when new.status='converted' then 'booked' else 'held' end,
            case when new.status='active' then new.expires_at end, new.group_id)
    on conflict (hold_id) do update set state=excluded.state, expires_at=excluded.expires_at, nights=excluded.nights, group_id=excluded.group_id;
  else delete from swim_availability where hold_id = new.id; end if;
  return new;
end $$;

-- Test confirm with party (lead angler + named anglers/juniors/guests), group aware
drop function if exists public.test_confirm_booking(uuid);
create or replace function public.test_confirm_booking(p_hold_id uuid, p_party jsonb default '[]')
returns public.bookings language plpgsql security definer set search_path = public, extensions as $$
declare h holds; x holds; n int; pn int; pj int; pg int; anglers int; juniors int; guests int; total int; dep int; b bookings; first bookings; excl boolean;
begin
  if coalesce((select value from private.settings where key='test_mode'),'off') <> 'on' then raise exception 'test mode is off' using errcode='42501'; end if;
  select * into h from holds where id = p_hold_id;
  if not found or h.user_id is distinct from (select auth.uid()) then raise exception 'not your hold' using errcode='42501'; end if;
  if h.status <> 'active' or h.expires_at < now() then raise exception 'hold expired' using errcode='P0001'; end if;
  if jsonb_typeof(p_party) <> 'array' or jsonb_array_length(p_party) > 12 then raise exception 'bad party'; end if;
  n := upper(h.nights) - lower(h.nights);
  select coalesce(min(amount_pence) filter (where kind='night'),0), coalesce(min(amount_pence) filter (where kind='junior'),0), coalesce(min(amount_pence) filter (where kind='guest'),0)
    into pn, pj, pg from prices where venue_id=h.venue_id and swim_id is null;
  anglers := 1 + (select count(*) from jsonb_array_elements(p_party) e where e->>'type'='angler');
  juniors := (select count(*) from jsonb_array_elements(p_party) e where e->>'type'='junior');
  guests := (select count(*) from jsonb_array_elements(p_party) e where e->>'type'='guest');
  excl := h.group_id is not null;
  for x in select * from holds where (id = h.id) or (excl and group_id = h.group_id) order by id loop
    total := n * (pn * case when excl then 1 else anglers end + case when excl then 0 else pj*juniors + pg*guests end);
    if excl and first.id is null then total := total + n*(pj*juniors + pg*guests) + n*pn*greatest(anglers-1,0); end if;
    dep := ceil(total * coalesce((select deposit_percent from venues where id=h.venue_id),100) / 100.0);
    b := private.confirm_booking(x.id, total, dep, 'TEST_NO_PAYMENT_'||x.id, anglers::smallint, guests::smallint);
    update bookings set party = case when first.id is null then p_party else '[]' end, group_id = x.group_id, is_exclusive = excl where id = b.id returning * into b;
    if first.id is null then first := b; end if;
  end loop;
  return first;
end $$;
revoke all on function public.test_confirm_booking(uuid,jsonb) from public, anon;
grant execute on function public.test_confirm_booking(uuid,jsonb) to authenticated;

-- Self-serve cancel (group aware), within venue rule shown to angler; returns refund note
drop function if exists public.cancel_booking(uuid);
create or replace function public.cancel_booking(p_booking_id uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare b bookings; v venues; days int; note text;
begin
  select * into b from bookings where id = p_booking_id for update;
  if not found then raise exception 'not found'; end if;
  if b.user_id is distinct from (select auth.uid()) and not private.is_venue_staff(b.venue_id) then raise exception 'not allowed' using errcode='42501'; end if;
  if b.status <> 'confirmed' then raise exception 'already cancelled'; end if;
  if lower(b.nights) <= current_date then raise exception 'session already started' using errcode='P0001'; end if;
  select * into v from venues where id = b.venue_id;
  days := lower(b.nights) - current_date;
  note := case when days >= v.cancel_free_days then 'Full refund (test mode: no money moved)'
               when v.cancel_after='no_refund' then 'No refund under venue rules'
               when v.cancel_after='full_refund' then 'Full refund' else 'Deposit kept by venue' end;
  update bookings set status='cancelled' where id = b.id or (b.group_id is not null and group_id = b.group_id);
  update holds set status='released' where id in (select hold_id from bookings where id = b.id or (b.group_id is not null and group_id = b.group_id));
  return note;
end $$;
revoke all on function public.cancel_booking(uuid) from public, anon;
grant execute on function public.cancel_booking(uuid) to authenticated;

-- Search by date and party: venues with free swims of enough capacity
create or replace function public.search_free(p_arrive date, p_depart date, p_party int default 1)
returns table (venue_id bigint, free_swims int) language sql stable security invoker set search_path = public as $$
  select s.venue_id, count(*)::int from swims s join venues v on v.id = s.venue_id and v.bookable
  where s.is_open and s.capacity >= p_party
    and not exists (select 1 from swim_availability a where a.swim_id = s.id and a.nights && daterange(p_arrive, p_depart, '[)')
                    and (a.state <> 'held' or a.expires_at > now()))
  group by s.venue_id;
$$;
grant execute on function public.search_free(date,date,int) to anon, authenticated;

-- Fake test data for the new features (Ofcom drama numbers, not real)
update public.venues set booking_mode='day_ticket', phone_display='01632 960001' where id=900001;
update public.venues set booking_mode='day_ticket', phone_display='01632 960002' where id=900002;
update public.venues set booking_mode='members_only', phone_display='01632 960003' where id=900003;
update public.venues set booking_mode='day_ticket', phone_display='01632 960004' where id=900004;
update public.lakes set exclusive_allowed = true where id in ('aaaaaaaa-0000-0000-0000-000000000004');
update public.swims set map_x=20, map_y=70, notes='Shallow margin, reeds (example)' where id='bbbbbbbb-0000-0000-0000-000000000001';
update public.swims set map_x=55, map_y=25, notes='Point swim, wind-facing (example)' where id='bbbbbbbb-0000-0000-0000-000000000002';
update public.swims set map_x=82, map_y=62, notes='Island chuck, 60 m (example)' where id='bbbbbbbb-0000-0000-0000-000000000003';
update public.swims set map_x=30, map_y=40 where id='bbbbbbbb-0000-0000-0000-000000000021';
update public.swims set map_x=70, map_y=60 where id='bbbbbbbb-0000-0000-0000-000000000022';
update public.swims set map_x=25, map_y=50 where id='bbbbbbbb-0000-0000-0000-000000000041';
update public.swims set map_x=75, map_y=45 where id='bbbbbbbb-0000-0000-0000-000000000042';
insert into public.prices (venue_id, kind, amount_pence) select v,k,a from (values (900001,'guest',500),(900001,'junior',1500),(900004,'guest',500),(900004,'junior',2000),(900002,'junior',1200)) t(v,k,a)
 where not exists (select 1 from public.prices p where p.venue_id=t.v and p.kind=t.k);
