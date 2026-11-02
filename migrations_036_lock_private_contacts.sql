-- 036 (TEST): lock down raw contact data. Anon and angler API reads can no longer see venues.phone_display, and bailiff /
-- secretary / gate-postcode details are moved out of venues.data into a staff/admin-only table. Clients read the rule-filtered
-- venues.public_phone instead (business-flagged, never for club waters). Owners/staff of the venue and admins keep access via
-- venue_private_contacts (RLS) and venue_contact_settings(). Toggle: set_public_booking_number() (default off).
create table if not exists public.venue_private_contacts (
  venue_id bigint primary key references public.venues(id) on delete cascade,
  bailiff_phone text, secretary_name text, secretary_phone text, gate_postcode text, updated_at timestamptz not null default now());
alter table public.venue_private_contacts enable row level security;
revoke all on public.venue_private_contacts from anon;
drop policy if exists vpc_staff_admin on public.venue_private_contacts;
create policy vpc_staff_admin on public.venue_private_contacts for all to authenticated
  using (private.is_venue_staff(venue_id) or private.is_admin()) with check (private.is_venue_staff(venue_id) or private.is_admin());

-- Any write that puts these keys into venues.data (e.g. a sync) gets them moved to the private table instead.
create or replace function private.venues_strip_private() returns trigger language plpgsql security definer set search_path = 'public' as $$
declare ks text[] := array['bailiff_phone','secretary_name','secretary_phone','secretary','gate_postcode'];
begin
  if new.data is not null and new.data ?| ks then
    insert into venue_private_contacts as p (venue_id, bailiff_phone, secretary_name, secretary_phone, gate_postcode)
      values (new.id, new.data->>'bailiff_phone', coalesce(new.data->>'secretary_name', new.data->>'secretary'), new.data->>'secretary_phone', new.data->>'gate_postcode')
      on conflict (venue_id) do update set bailiff_phone = coalesce(excluded.bailiff_phone, p.bailiff_phone), secretary_name = coalesce(excluded.secretary_name, p.secretary_name),
        secretary_phone = coalesce(excluded.secretary_phone, p.secretary_phone), gate_postcode = coalesce(excluded.gate_postcode, p.gate_postcode), updated_at = now();
    new.data := new.data - ks;
  end if;
  return new;
end $$;
drop trigger if exists venues_strip_private on public.venues;
create trigger venues_strip_private before insert or update of data on public.venues for each row execute function private.venues_strip_private();
-- (trigger is AFTER-insert safe for the FK because the venue row id exists for updates; for inserts the row is new, so defer via deferrable FK)
alter table public.venue_private_contacts drop constraint if exists venue_private_contacts_venue_id_fkey;
alter table public.venue_private_contacts add constraint venue_private_contacts_venue_id_fkey foreign key (venue_id) references public.venues(id) on delete cascade deferrable initially deferred;
update public.venues set data = data where data ?| array['bailiff_phone','secretary_name','secretary_phone','secretary','gate_postcode'];

-- Rule-filtered public number (mirrors private.public_contact / shared publicContact).
alter table public.venues add column if not exists public_phone text generated always as
  (case when booking_mode::text is distinct from 'members_only' and contact_phone_is_business then nullif(btrim(phone_display), '') end) stored;

-- Column privileges: every venues column except phone_display for anon/authenticated.
do $$ declare cols text; begin
  select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols from information_schema.columns
    where table_schema = 'public' and table_name = 'venues' and column_name <> 'phone_display';
  execute 'revoke select on public.venues from anon, authenticated';
  execute format('grant select (%s) on public.venues to anon, authenticated', cols);
end $$;

create or replace function public.venue_contact_settings(p_venue bigint) returns jsonb language plpgsql stable security definer set search_path = 'public' as $$
declare v venues; p venue_private_contacts;
begin
  if not (private.is_venue_staff(p_venue) or private.is_admin()) then raise exception 'not allowed'; end if;
  select * into v from venues where id = p_venue; select * into p from venue_private_contacts where venue_id = p_venue;
  return jsonb_build_object('phone_display', v.phone_display, 'public', v.contact_phone_is_business, 'public_phone', v.public_phone, 'club', v.booking_mode::text = 'members_only',
    'bailiff_phone', p.bailiff_phone, 'secretary_name', p.secretary_name, 'secretary_phone', p.secretary_phone, 'gate_postcode', p.gate_postcode);
end $$;
create or replace function public.set_public_booking_number(p_venue bigint, p_on boolean) returns jsonb language plpgsql security definer set search_path = 'public' as $$
begin
  if not (private.is_venue_staff(p_venue) or private.is_admin()) then raise exception 'not allowed'; end if;
  if not exists (select 1 from venues where id = p_venue and is_test) then raise exception 'test venues only in this build'; end if;
  update venues set contact_phone_is_business = coalesce(p_on, false) where id = p_venue;
  return public.venue_contact_settings(p_venue);
end $$;
revoke all on function public.venue_contact_settings(bigint), public.set_public_booking_number(bigint, boolean) from public, anon;
grant execute on function public.venue_contact_settings(bigint), public.set_public_booking_number(bigint, boolean) to authenticated;
