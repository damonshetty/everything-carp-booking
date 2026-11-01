-- 005: venue "Import existing bookings" (test project only; fake data)
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  venue_id bigint not null references public.venues on delete cascade,
  imported_by uuid references auth.users on delete set null,
  file_name text, rows_in_file int not null default 0, rows_imported int not null default 0, rows_rejected int not null default 0,
  created_at timestamptz not null default now(),
  undone_at timestamptz, undone_by uuid references auth.users on delete set null);
create index on public.import_batches (venue_id); create index on public.import_batches (imported_by); create index on public.import_batches (undone_by);
create table public.import_audit (
  id bigint generated always as identity primary key,
  batch_id uuid not null references public.import_batches on delete cascade,
  venue_id bigint not null references public.venues on delete cascade,
  actor uuid references auth.users on delete set null,
  action text not null check (action in ('import','undo')),
  detail jsonb not null default '{}', at timestamptz not null default now());
create index on public.import_audit (batch_id); create index on public.import_audit (venue_id); create index on public.import_audit (actor);
-- private contact: only venue staff can read; never exposed to anglers or availability
create table public.booking_venue_private (
  booking_id uuid primary key references public.bookings on delete cascade,
  venue_id bigint not null references public.venues on delete cascade,
  phone text, notes text);
create index on public.booking_venue_private (venue_id);

alter table public.bookings add column import_batch_id uuid references public.import_batches on delete set null,
  add column entered_by_venue boolean not null default false, add column party_size smallint;
create index on public.bookings (import_batch_id);
alter table public.bookings drop constraint if exists bookings_source_check;
alter table public.bookings add constraint bookings_source_check check (source in ('online','phone','cash','swimbooker','gocatch','email','walk_in','other'));
alter table public.holds add column import_batch_id uuid references public.import_batches on delete set null;
create index on public.holds (import_batch_id);

alter table public.import_batches enable row level security;
alter table public.import_audit enable row level security;
alter table public.booking_venue_private enable row level security;
create policy import_batches_staff on public.import_batches for select to authenticated using (private.is_venue_staff(venue_id));
create policy import_audit_staff on public.import_audit for select to authenticated using (private.is_venue_staff(venue_id));
create policy bvp_staff on public.booking_venue_private for select to authenticated using (private.is_venue_staff(venue_id));
-- writes only through the functions below

create or replace function private.norm_swim(t text) returns text language sql immutable as $$
  select regexp_replace(regexp_replace(lower(coalesce(t,'')), '\(test\)|swim|peg|no\.?|#', '', 'g'), '[^a-z0-9]', '', 'g') $$;

-- rows: [{row, swim, start, end, nights, name, party, paid_pence, source, notes, phone}] with ISO dates (client parses UK formats)
create or replace function private.import_check(p_venue bigint, p_rows jsonb)
returns table(row_no int, status text, reason text, swim_id uuid, swim_name text, arrive date, depart date)
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not private.is_venue_staff(p_venue) then raise exception 'not venue staff' using errcode='42501'; end if;
  return query
  with r as (
    select (x->>'row')::int rn, x->>'swim' sw,
           case when x->>'start' ~ '^\d{4}-\d{2}-\d{2}$' then (x->>'start')::date end a,
           case when x->>'end' ~ '^\d{4}-\d{2}-\d{2}$' then (x->>'end')::date
                when x->>'start' ~ '^\d{4}-\d{2}-\d{2}$' and (x->>'nights') ~ '^\d+$' then (x->>'start')::date + (x->>'nights')::int end d,
           coalesce(nullif(trim(x->>'name'),''),'') nm
    from jsonb_array_elements(p_rows) x),
  m as (select r.*, (select s.id from swims s where s.venue_id=p_venue and (private.norm_swim(s.name)=private.norm_swim(r.sw) or s.id::text=r.sw) order by s.name limit 1) sid from r),
  e as (select m.*, case
      when m.a is null or m.d is null then 'bad_date:start/end missing or not a date'
      when m.d <= m.a then 'bad_date:end is not after start'
      when m.d - m.a > 60 then 'bad_date:more than 60 nights'
      when m.sid is null then 'unknown_swim:no swim called "' || coalesce(m.sw,'') || '"'
      when m.nm = '' then 'bad_row:lead angler name missing'
      when exists (select 1 from swim_availability sa where sa.swim_id=m.sid and sa.nights && daterange(m.a,m.d,'[)'))
        then 'clash_existing:' || (select string_agg(distinct sa.state,'/') from swim_availability sa where sa.swim_id=m.sid and sa.nights && daterange(m.a,m.d,'[)')) || ' on those nights'
      end err from m)
  select e.rn, coalesce(split_part(e.err,':',1),
           case when exists (select 1 from e o where o.rn<>e.rn and o.err is null and o.sid=e.sid and daterange(o.a,o.d,'[)') && daterange(e.a,e.d,'[)')) then 'clash_in_file' else 'ok' end),
         coalesce(substr(e.err, strpos(e.err,':')+1),
           (select 'overlaps row ' || string_agg(o.rn::text, ', ' order by o.rn) from e o where o.rn<>e.rn and o.err is null and o.sid=e.sid and daterange(o.a,o.d,'[)') && daterange(e.a,e.d,'[)'))),
         e.sid, (select s.name from swims s where s.id=e.sid), e.a, e.d
  from e order by e.rn;
end $$;

create or replace function public.import_preview(p_venue bigint, p_rows jsonb)
returns table(row_no int, status text, reason text, swim_id uuid, swim_name text, arrive date, depart date)
language sql security definer set search_path = public, extensions as $$ select * from private.import_check(p_venue, p_rows) $$;

create or replace function public.import_commit(p_venue bigint, p_rows jsonb, p_file text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare b uuid; c record; x jsonb; h uuid; bk uuid; ok int := 0; bad int := 0; src text;
begin
  if not private.is_venue_staff(p_venue) then raise exception 'not venue staff' using errcode='42501'; end if;
  if jsonb_array_length(p_rows) > 2000 then raise exception 'max 2000 rows per import'; end if;
  insert into import_batches (venue_id, imported_by, file_name, rows_in_file) values (p_venue, auth.uid(), left(p_file,200), jsonb_array_length(p_rows)) returning id into b;
  for c in select * from private.import_check(p_venue, p_rows) loop
    if c.status <> 'ok' then bad := bad + 1; continue; end if;
    select y into x from jsonb_array_elements(p_rows) y where (y->>'row')::int = c.row_no limit 1;
    src := lower(regexp_replace(coalesce(x->>'source','phone'),'[^a-zA-Z_]','','g'));
    if src not in ('online','phone','cash','swimbooker','gocatch','email','walk_in') then src := 'other'; end if;
    begin
      insert into holds (swim_id, venue_id, nights, kind, status, import_batch_id) values (c.swim_id, p_venue, daterange(c.arrive,c.depart,'[)'), 'manual', 'converted', b) returning id into h;
      insert into bookings (hold_id, swim_id, venue_id, source, nights, anglers, party_size, total_pence, paid_now_pence, customer_name, entered_by_venue, import_batch_id)
        values (h, c.swim_id, p_venue, src, daterange(c.arrive,c.depart,'[)'), 1, greatest(1, least(20, coalesce(nullif(x->>'party','')::int,1))),
                greatest(0, coalesce(nullif(x->>'paid_pence','')::int,0)), greatest(0, coalesce(nullif(x->>'paid_pence','')::int,0)), left(trim(x->>'name'),80), true, b)
        returning id into bk;
      if coalesce(trim(x->>'phone'),'') <> '' or coalesce(trim(x->>'notes'),'') <> '' then
        insert into booking_venue_private values (bk, p_venue, nullif(left(trim(x->>'phone'),30),''), nullif(left(trim(x->>'notes'),500),''));
      end if;
      ok := ok + 1;
    exception when exclusion_violation then bad := bad + 1;  -- someone booked it between preview and commit
    end;
  end loop;
  update import_batches set rows_imported = ok, rows_rejected = bad where id = b;
  insert into import_audit (batch_id, venue_id, actor, action, detail) values (b, p_venue, auth.uid(), 'import', jsonb_build_object('file', left(p_file,200), 'imported', ok, 'rejected', bad));
  return jsonb_build_object('batch_id', b, 'imported', ok, 'rejected', bad);
end $$;

create or replace function public.import_undo(p_batch uuid)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare v bigint; n int;
begin
  select venue_id into v from import_batches where id = p_batch and undone_at is null;
  if v is null or not private.is_venue_staff(v) then raise exception 'batch not found or already undone' using errcode='42501'; end if;
  update bookings set status = 'cancelled' where import_batch_id = p_batch and status = 'confirmed';
  get diagnostics n = row_count;
  update holds set status = 'released' where import_batch_id = p_batch and status in ('active','converted');
  update import_batches set undone_at = now(), undone_by = auth.uid() where id = p_batch;
  insert into import_audit (batch_id, venue_id, actor, action, detail) values (p_batch, v, auth.uid(), 'undo', jsonb_build_object('cancelled', n));
  return n;
end $$;

revoke all on function public.import_preview(bigint,jsonb), public.import_commit(bigint,jsonb,text), public.import_undo(uuid) from public, anon;
grant execute on function public.import_preview(bigint,jsonb), public.import_commit(bigint,jsonb,text), public.import_undo(uuid) to authenticated;
revoke all on function private.import_check(bigint,jsonb) from public, anon, authenticated;
alter function private.norm_swim(text) set search_path = pg_catalog;
