-- 038 (TEST): Damon's approved directory rules.
-- 1) Commercial fishery business numbers from the official listing are shown; clubs/members-only and unverified stay off.
-- 2) Public address = the lake's own postcode (venues.postcode) or an official club/clubhouse address (data.address_kind = 'official_clubhouse').
--    Any other street lines move to the protected table.
-- 3) Owner = business/club/trading name only. Anything that doesn't clearly read as one moves to the protected table.
-- Moved rows carry reasons in venue_private_contacts.review_reason and are listed in notes/contact-review-for-damon.csv.
alter table public.venues add column if not exists phone_source text check (phone_source in ('official_listing','owner_setup','unverified'));
alter table public.venue_private_contacts add column if not exists street text, add column if not exists street2 text,
  add column if not exists owner_name text, add column if not exists review_reason text[];

create or replace function private.is_club_water(p_mode text, p_data jsonb) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_mode, '') = 'members_only' or coalesce(p_data->>'booking_type', '') in ('members_only','group_only')
    or coalesce(p_data->>'club_or_owner', '') ~* '(angling|anglers|fishing) (club|association|society)|\mangling assoc|\mAC\M|piscatorial|preservation society|\mclub\M'
$$;
create or replace function private.owner_ok(o text, vname text) returns boolean language plpgsql immutable set search_path = '' as $$
declare biz text := '(fisher(y|ies)|angl(ing|ers?)|club|\mAC\M|associat|societ|\mltd\M|limited|\mplc\M|\mllp\M|council|corporation|trust|estates?\M|farms?\M|lakes?\M|pools?\M|ponds?\M|waters?\M|leisure|holiday|park|consortium|\minn\M|hotel|hospitality|piscatorial|syndicate|partnership|group|carp|canal|river|reservoir|\mmere\M|pits?\M|marina|country|cent(re|er)|resort|lodge|manor|\mhall\M|castle|company|enterprises|services|nature|wildlife|national|district|borough|\mcity\M|county|parish|rspb|environment agency|forest|fishing|sports|\marms\M|\mfarm)';
  p text;
begin
  if o is null or btrim(o) = '' then return true; end if;
  if lower(btrim(o)) = lower(btrim(coalesce(vname, ''))) then return true; end if;
  if o !~* biz then return false; end if;
  for p in select m[1] from regexp_matches(o, '\(([^)]*)\)', 'g') m loop
    if p !~* biz then return false; end if;
  end loop;
  return true;
end $$;

-- Strip trigger: previous keys plus street lines and non-business owner names.
create or replace function private.venues_strip_private() returns trigger language plpgsql security definer set search_path = 'public' as $$
declare ks text[] := array['bailiff_phone','secretary_name','secretary_phone','secretary','gate_postcode'];
  st text; st2 text; own text; why text[] := '{}';
begin
  if new.data is null then return new; end if;
  if coalesce(new.data->>'address_kind', '') <> 'official_clubhouse' and (coalesce(new.data->>'street', '') <> '' or coalesce(new.data->>'street2', '') <> '') then
    st := nullif(new.data->>'street', ''); st2 := nullif(new.data->>'street2', ''); why := why || 'address: street line is not the lake postcode or an official clubhouse address'::text;
  end if;
  if not private.owner_ok(new.data->>'club_or_owner', new.name) then
    own := new.data->>'club_or_owner';
    why := why || case when (new.data->>'club_or_owner') ~ '\(' and private.owner_ok(regexp_replace(new.data->>'club_or_owner', '\s*\([^)]*\)', '', 'g'), new.name)
      then 'owner: bracketed part may be a private individual''s name'::text else 'owner: no business, club or trading-name wording'::text end;
  end if;
  if new.data ?| ks or st is not null or st2 is not null or own is not null then
    insert into venue_private_contacts as p (venue_id, bailiff_phone, secretary_name, secretary_phone, gate_postcode, street, street2, owner_name, review_reason)
      values (new.id, new.data->>'bailiff_phone', coalesce(new.data->>'secretary_name', new.data->>'secretary'), new.data->>'secretary_phone', new.data->>'gate_postcode', st, st2, own, nullif(why, '{}'))
      on conflict (venue_id) do update set bailiff_phone = coalesce(excluded.bailiff_phone, p.bailiff_phone), secretary_name = coalesce(excluded.secretary_name, p.secretary_name),
        secretary_phone = coalesce(excluded.secretary_phone, p.secretary_phone), gate_postcode = coalesce(excluded.gate_postcode, p.gate_postcode),
        street = coalesce(excluded.street, p.street), street2 = coalesce(excluded.street2, p.street2), owner_name = coalesce(excluded.owner_name, p.owner_name),
        review_reason = (select array_agg(distinct r) from unnest(coalesce(p.review_reason, '{}') || coalesce(excluded.review_reason, '{}')) r), updated_at = now();
    new.data := new.data - ks;
    if st is not null or st2 is not null then new.data := new.data - array['street','street2']; end if;
    if own is not null then new.data := new.data - 'club_or_owner'; end if;
  end if;
  return new;
end $$;

-- Default for new numbers: ON only when the number came from the official listing and the water is not a club water.
create or replace function private.venues_default_business_number() returns trigger language plpgsql set search_path = 'public' as $$
begin
  if tg_op = 'INSERT' or new.phone_display is distinct from old.phone_display or new.phone_source is distinct from old.phone_source then
    if nullif(btrim(coalesce(new.phone_display, '')), '') is null or private.is_club_water(new.booking_mode::text, new.data) or coalesce(new.phone_source, '') <> 'official_listing' then
      if tg_op = 'INSERT' or new.phone_display is distinct from old.phone_display then new.contact_phone_is_business := false; end if;
    else new.contact_phone_is_business := true; end if;
  end if;
  return new;
end $$;
drop trigger if exists venues_default_business_number on public.venues;
create trigger venues_default_business_number before insert or update of phone_display, phone_source on public.venues for each row execute function private.venues_default_business_number();

-- public_phone also hides numbers on club waters identified from booking_type / owner wording.
alter table public.venues drop column if exists public_phone;
alter table public.venues add column public_phone text generated always as
  (case when not private.is_club_water(booking_mode::text, data) and contact_phone_is_business then nullif(btrim(phone_display), '') end) stored;

-- Test fixtures: provenance (900001/2/4 business numbers from their listing; 900010 unverified; 900003 club).
update public.venues set phone_source = 'official_listing' where id in (900001, 900002, 900004) and phone_display is not null;
update public.venues set phone_source = 'unverified' where id = 900010;

-- 1) Migrate: commercial fisheries with a published official-listing phone -> ON.
update public.venues set contact_phone_is_business = true
  where nullif(btrim(coalesce(phone_display, '')), '') is not null and phone_source = 'official_listing'
    and not private.is_club_water(booking_mode::text, data) and not contact_phone_is_business;

-- 2+3) Move failing address / owner data out of venues.data.
update public.venues set data = data where data ?| array['street','street2','club_or_owner'];
select public.ec_refresh_search();

-- Column privileges again (public_phone was re-created; phone_source is internal so not exposed).
do $$ declare cols text; begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols from information_schema.columns
    where table_schema = 'public' and table_name = 'venues' and column_name not in ('phone_display', 'phone_source');
  execute 'revoke select on public.venues from anon, authenticated';
  execute format('grant select (%s) on public.venues to anon, authenticated', cols);
end $$;
