-- 006: real public venue directory (read-only, call-to-book) + search
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists postgis with schema extensions;

alter table public.venues add column if not exists is_test boolean not null default false;
alter table public.venues add column if not exists search_doc text;
alter table public.venues add column if not exists name_norm text;
alter table public.venues add column if not exists place_norm text;
alter table public.venues add column if not exists pc_norm text;
alter table public.venues add column if not exists pc_out text;
alter table public.venues add column if not exists geog extensions.geography(Point,4326);
update public.venues set is_test = true where id >= 900000;

create or replace function public.ec_norm(t text) returns text language sql immutable parallel safe
set search_path = '' as $$
  select btrim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(t,''))), '[^a-z0-9]+', ' ', 'g'))
$$;

create table if not exists public.search_aliases (alias text primary key, canon text not null);
alter table public.search_aliases enable row level security;
drop policy if exists search_aliases_read on public.search_aliases;
create policy search_aliases_read on public.search_aliases for select using (true);
insert into public.search_aliases values
 ('derry','londonderry'),('county derry','county londonderry'),('co derry','county londonderry'),('ni','northern ireland'),
 ('n ireland','northern ireland'),('ulster','northern ireland'),('cymru','wales'),('alba','scotland'),('co antrim','county antrim'),
 ('co down','county down'),('co armagh','county armagh'),('co tyrone','county tyrone'),('co fermanagh','county fermanagh'),
 ('brum','birmingham'),('notts','nottinghamshire'),('lancs','lancashire'),('yorks','yorkshire'),('glos','gloucestershire'),
 ('herts','hertfordshire'),('bucks','buckinghamshire'),('beds','bedfordshire'),('cambs','cambridgeshire'),('leics','leicestershire'),
 ('northants','northamptonshire'),('staffs','staffordshire'),('wilts','wiltshire'),('worcs','worcestershire'),('oxon','oxfordshire'),
 ('hants','hampshire'),('berks','berkshire'),('lincs','lincolnshire'),('derbys','derbyshire'),('shrops','shropshire')
on conflict (alias) do update set canon = excluded.canon;

create table if not exists public.search_terms (term text primary key);
alter table public.search_terms enable row level security;
drop policy if exists search_terms_read on public.search_terms;
create policy search_terms_read on public.search_terms for select using (true);
create index if not exists search_terms_trgm on public.search_terms using gin (term extensions.gin_trgm_ops);
-- rebuild derived search columns (call after any load)
create or replace function public.ec_refresh_search() returns void language sql security definer
set search_path = '' as $$
  update public.venues v set
    name_norm = public.ec_norm(v.name),
    place_norm = ' ' || public.ec_norm(concat_ws(' ', v.town, v.data->>'nearest_town', v.county, v.data->>'county_field', v.nation)) || ' ',
    pc_norm = nullif(upper(regexp_replace(coalesce(v.postcode,''), '\s', '', 'g')), ''),
    pc_out = nullif(upper(split_part(btrim(coalesce(v.postcode,'')), ' ', 1)), ''),
    geog = case when v.lat is not null and v.lng is not null then extensions.st_setsrid(extensions.st_makepoint(v.lng, v.lat), 4326)::extensions.geography end,
    search_doc = public.ec_norm(concat_ws(' ', v.name, v.town, v.data->>'nearest_town', v.county, v.data->>'county_field', v.nation, v.postcode,
       split_part(btrim(coalesce(v.postcode,'')), ' ', 1),
       case when v.county ilike '%londonderry%' or v.county ilike '%derry%' or v.town ilike 'derry%' or v.town ilike 'londonderry%' then 'derry londonderry county londonderry' end,
       case when v.nation = 'Northern Ireland' then 'ni ulster' end,
       v.data->>'river_name', v.data->>'club_or_owner'));
  delete from public.search_terms where true;
  insert into public.search_terms (term)
  select distinct t from (
    select public.ec_norm(x) t from public.venues v,
      lateral unnest(array[v.town, v.data->>'nearest_town', v.county, v.data->>'county_field', v.nation, v.name, v.data->>'club_or_owner', v.data->>'river_name']) x
    where not v.is_test
    union select alias from public.search_aliases union select canon from public.search_aliases
  ) z where length(t) > 2 on conflict do nothing;
$$;
revoke all on function public.ec_refresh_search() from public, anon, authenticated;

create index if not exists venues_doc_trgm on public.venues using gin (search_doc extensions.gin_trgm_ops);
create index if not exists venues_name_trgm on public.venues using gin (name_norm extensions.gin_trgm_ops);
create index if not exists venues_pc_out on public.venues (pc_out);
create index if not exists venues_pc_norm on public.venues (pc_norm);
create index if not exists venues_geog on public.venues using gist (geog);
create index if not exists venues_rank_name on public.venues (commercial_first_rank, name);

-- imported directory venues are read-only for every client role (RLS: only venues_read select policy exists);
-- belt and braces: they can never become bookable or get swims/staff
create or replace function public.ec_guard_directory() returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.venues v where v.id = new.venue_id and not v.is_test) then
    raise exception 'directory venue % is call-to-book only in TEST', new.venue_id using errcode = '42501';
  end if; return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['venue_staff','lakes','swims','holds','bookings'] loop
    execute format('drop trigger if exists ec_guard_directory on public.%I', t);
    execute format('create trigger ec_guard_directory before insert on public.%I for each row execute function public.ec_guard_directory()', t);
  end loop; end $$;
alter table public.venues drop constraint if exists venues_directory_not_bookable;
alter table public.venues add constraint venues_directory_not_bookable check (is_test or not bookable);

create or replace function public.search_venues(
  q text default null, p_lat double precision default null, p_lng double precision default null,
  p_radius_km double precision default null, p_mode text default 'all', p_night text default null,
  p_book_online boolean default false, p_lim int default 50, p_off int default 0)
returns table (id bigint, slug text, name text, town text, county text, nation text, postcode text,
  lat double precision, lng double precision, booking_type text, badge text, badge_label text,
  day_price numeric, night_price numeric, night text, online_url text, url text, rank smallint,
  tier int, score real, distance_km double precision, matched text, total bigint)
language plpgsql stable set search_path = '' as $$
declare n text := public.ec_norm(q); c text := upper(regexp_replace(coalesce(q,''), '\s', '', 'g'));
  is_out boolean; is_full boolean; fixed text; here extensions.geography; strong boolean; rad double precision;
begin
  n := coalesce((select a.canon from public.search_aliases a where a.alias = n), n);
  is_full := c ~ '^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$';
  is_out := not is_full and c ~ '^[A-Z]{1,2}[0-9][A-Z0-9]?$';
  if p_lat is not null and p_lng is not null then here := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography; end if;
  rad := coalesce(p_radius_km, case when n = '' or is_full then 50 when is_out then 25 end);
    strong := n = '' or is_full or is_out or exists (select 1 from public.venues v where not v.is_test and (v.search_doc like '%' || n || '%'));
  if not strong then
    select t.term into fixed from public.search_terms t
      where extensions.similarity(t.term, n) > 0.4 order by extensions.similarity(t.term, n) desc, length(t.term) limit 1;
    if fixed is not null then n := coalesce((select a.canon from public.search_aliases a where a.alias = fixed), fixed); strong := true; end if;
  end if;
  return query
  with base as (
    select v.*, (v.data->>'booking_type') bt,
      case when here is null then null else extensions.st_distance(v.geog, here) / 1000 end dk
    from public.venues v
    where not v.is_test
      and (p_mode = 'all' or (p_mode = 'day_ticket' and v.data->>'booking_type' in ('walk_up','prebook'))
           or (p_mode = 'members_only' and v.data->>'booking_type' in ('members_only','group_only')))
      and (p_night is null or (p_night = 'yes' and v.data->>'night_fishing_filter' = 'Yes')
           or (p_night = 'no' and v.data->>'night_fishing_filter' = 'No')
           or (p_night = 'unknown' and coalesce(v.data->>'night_fishing_filter','') = ''))
      and (not p_book_online or coalesce(nullif(v.data->>'booking_url',''), nullif(v.data->>'permit_online_url','')) is not null)
      and (rad is null or here is null or (is_out and v.pc_out = c) or extensions.st_dwithin(v.geog, here, rad * 1000))
  ), m as (
    select b.*,
      case when is_full and b.pc_norm = c then 0
           when is_out and b.pc_out = c then 1
           when n = '' or ((is_full or is_out) and here is not null) then 3
           when b.name_norm = n then 0
           when b.name_norm like n || '%' or b.name_norm like '% ' || n || '%' then 1
           when b.place_norm like '% ' || n || ' %' then 2
           when (' ' || b.search_doc || ' ') like '% ' || n || ' %' then 2
           when b.search_doc like '%' || n || '%' then 3
           else 4 end tr,
      1::real sc
    from base b
  ), f as (
    select * from m where n = '' or ((is_full or is_out) and here is not null)
      or (is_full and m.tr = 0) or (is_out and m.tr = 1)
      or (not is_full and not is_out and m.tr <= 3)
  )
  select f.id, f.slug, f.name, f.town, f.county, f.nation, f.postcode, f.lat, f.lng, f.bt,
    f.status_badge, f.data->'status_badge'->>'label',
    nullif(least(coalesce((f.data->'prices_gbp'->>'day_per_angler')::numeric, 1e9), coalesce((f.data->'prices_gbp'->>'day_1rod')::numeric, 1e9), coalesce((f.data->'prices_gbp'->>'day_2rod')::numeric, 1e9)), 1e9),
    nullif(least(coalesce((f.data->'prices_gbp'->>'night_24h')::numeric, 1e9), coalesce((f.data->'prices_gbp'->>'night_session')::numeric, 1e9)), 1e9),
    coalesce(nullif(f.data->>'night_fishing_filter',''), 'Unknown'),
    coalesce(nullif(f.data->>'booking_url',''), nullif(f.data->>'permit_online_url','')),
    f.data->>'url', f.commercial_first_rank, f.tr, f.sc::real, round(f.dk::numeric, 1)::double precision,
    case when fixed is not null then 'did you mean: ' || fixed when is_out or is_full then 'postcode' end,
    count(*) over ()
  from f
  order by case when f.tr = 0 then 0 else 1 end, f.tr, coalesce(f.commercial_first_rank, 1), f.dk nulls last,
    f.name
  limit least(greatest(p_lim, 1), 200) offset greatest(p_off, 0);
end $$;
grant execute on function public.search_venues(text,double precision,double precision,double precision,text,text,boolean,int,int) to anon, authenticated;
