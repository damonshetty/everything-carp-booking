-- 018 (TEST ONLY): venue onboarding wizard, admin "we'll set it up" drafts, free diary mode, angler message outbox (never sent).
alter table public.venues add column if not exists diary_mode boolean not null default false,
  add column if not exists onboarding jsonb not null default '{}'::jsonb,
  add column if not exists claimed_by uuid references auth.users(id) on delete set null;

create table if not exists private.admins (user_id uuid primary key references auth.users(id) on delete cascade);
create or replace function private.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from private.admins where user_id = auth.uid()) $$;
create or replace function public.am_i_admin() returns boolean language sql stable security definer set search_path = '' as $$ select private.is_admin() $$;

-- Test venue used by the onboarding wizard (fake data).
insert into public.venues (id, slug, name, town, county, nation, is_test, bookable)
values (900010, 'test-kingfisher-pits', 'Kingfisher Pits (TEST onboarding)', 'Testtown', 'Testshire', 'England', true, false) on conflict (id) do nothing;

create or replace function private.onb_mark(o jsonb, s text) returns jsonb language sql immutable as
$$ select o || jsonb_build_object('done', (select coalesce(jsonb_agg(distinct x), '[]') from (select jsonb_array_elements_text(coalesce(o->'done','[]')) x union select s) q), 'saved_at', now()) $$;
create or replace function private.onb_need_staff(p_venue bigint) returns void language plpgsql stable security definer set search_path = '' as
$$ begin if not private.is_venue_staff(p_venue) then raise exception 'not venue staff' using errcode = '42501'; end if; end $$;

create or replace function public.claim_test_venue(p_venue bigint) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare v venues;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into v from venues where id = p_venue for update;
  if not found or not v.is_test then raise exception 'only TEST venues can be claimed in this build' using errcode = '42501'; end if;
  if exists (select 1 from venue_staff where venue_id = p_venue and role = 'owner' and user_id <> auth.uid()) then return jsonb_build_object('ok', false, 'reason', 'already_claimed'); end if;
  insert into venue_staff (venue_id, user_id, role) values (p_venue, auth.uid(), 'owner') on conflict (venue_id, user_id) do update set role = 'owner';
  update venues set claimed_by = auth.uid(), onboarding = private.onb_mark(onboarding, 'claim') where id = p_venue;
  return jsonb_build_object('ok', true);
end $$;

-- Stripe Express is a STUB: no Stripe call, no key. Writes a clearly fake account id and leaves charges disabled.
create or replace function public.onb_stripe_stub(p_venue bigint) returns jsonb language plpgsql security definer set search_path = 'public' as $$
begin perform private.onb_need_staff(p_venue);
  insert into venue_payouts (venue_id, stripe_account_id, charges_enabled) values (p_venue, 'acct_TEST_STUB_' || p_venue, false)
    on conflict (venue_id) do update set stripe_account_id = excluded.stripe_account_id, charges_enabled = false;
  update venues set onboarding = private.onb_mark(onboarding, 'stripe') where id = p_venue;
  return jsonb_build_object('ok', true, 'stub', true, 'account', 'acct_TEST_STUB_' || p_venue);
end $$;

-- Shared by the wizard and accepted admin drafts. p = {lakes:[{name, swims:[name..]}], prices:{night,day,guest,junior} (pence), deposit_percent}
create or replace function private.apply_layout(p_venue bigint, p jsonb) returns void language plpgsql security definer set search_path = 'public' as $$
declare l jsonb; s text; lid uuid; k text;
begin
  for l in select * from jsonb_array_elements(coalesce(p->'lakes','[]')) loop
    if coalesce(trim(l->>'name'),'') = '' then continue; end if;
    select id into lid from lakes where venue_id = p_venue and lower(name) = lower(trim(l->>'name'));
    if lid is null then insert into lakes (venue_id, name) values (p_venue, left(trim(l->>'name'), 80)) returning id into lid; end if;
    for s in select trim(x) from jsonb_array_elements_text(coalesce(l->'swims','[]')) x loop
      if s <> '' and not exists (select 1 from swims where lake_id = lid and lower(name) = lower(s)) then insert into swims (lake_id, venue_id, name) values (lid, p_venue, left(s, 60)); end if;
    end loop; lid := null;
  end loop;
  if p ? 'prices' then
    for k in select unnest(array['night','day','guest','junior']) loop
      if (p->'prices'->>k) is not null then
        if (p->'prices'->>k)::int < 0 or (p->'prices'->>k)::int > 100000 then raise exception 'price out of range: %', k; end if;
        delete from prices where venue_id = p_venue and swim_id is null and kind = k;
        insert into prices (venue_id, kind, amount_pence) values (p_venue, k, (p->'prices'->>k)::int);
      end if; end loop;
  end if;
  if p ? 'deposit_percent' then update venues set deposit_percent = nullif((p->>'deposit_percent')::int, 0) where id = p_venue; end if;
end $$;

create or replace function public.onb_save_lakes(p_venue bigint, p_lakes jsonb) returns jsonb language plpgsql security definer set search_path = 'public' as $$
begin perform private.onb_need_staff(p_venue); perform private.apply_layout(p_venue, jsonb_build_object('lakes', p_lakes));
  if not exists (select 1 from swims where venue_id = p_venue) then return jsonb_build_object('ok', false, 'reason', 'add at least one swim'); end if;
  update venues set onboarding = private.onb_mark(onboarding, 'lakes') where id = p_venue; return jsonb_build_object('ok', true);
end $$;

create or replace function public.onb_save_prices(p_venue bigint, p_prices jsonb, p_deposit int) returns jsonb language plpgsql security definer set search_path = 'public' as $$
begin perform private.onb_need_staff(p_venue);
  if coalesce((p_prices->>'night')::int, (p_prices->>'day')::int) is null then return jsonb_build_object('ok', false, 'reason', 'set a night or day price'); end if;
  if p_deposit is not null and (p_deposit < 1 or p_deposit > 100) then return jsonb_build_object('ok', false, 'reason', 'deposit must be 1-100%'); end if;
  perform private.apply_layout(p_venue, jsonb_build_object('prices', p_prices, 'deposit_percent', coalesce(p_deposit, 0)));
  update venues set onboarding = private.onb_mark(onboarding, 'prices') where id = p_venue; return jsonb_build_object('ok', true);
end $$;

create or replace function public.onb_save_policy(p_venue bigint, p_free_days int, p_after text) returns jsonb language plpgsql security definer set search_path = 'public' as $$
begin perform private.onb_need_staff(p_venue);
  if p_free_days < 0 or p_free_days > 60 or p_after not in ('deposit_kept','no_refund','full_refund') then return jsonb_build_object('ok', false, 'reason', 'invalid policy'); end if;
  update venues set cancel_free_days = p_free_days, cancel_after = p_after, onboarding = private.onb_mark(onboarding, 'policy') where id = p_venue; return jsonb_build_object('ok', true);
end $$;

-- Finish: online (needs the Stripe stub step) or free diary mode (no online payments).
create or replace function public.onb_finish(p_venue bigint, p_online boolean) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare d jsonb; miss text[];
begin perform private.onb_need_staff(p_venue);
  select coalesce(onboarding->'done','[]') into d from venues where id = p_venue;
  select array_agg(x) into miss from unnest(array['claim','lakes','prices','policy'] || case when p_online then array['stripe'] else '{}'::text[] end) x where not d ? x;
  if miss is not null then return jsonb_build_object('ok', false, 'reason', 'missing', 'missing', to_jsonb(miss)); end if;
  update venues set bookable = p_online and is_test, diary_mode = not p_online,
    onboarding = onboarding || jsonb_build_object('finished_at', now(), 'mode', case when p_online then 'online' else 'diary' end) where id = p_venue;
  return jsonb_build_object('ok', true);
end $$;

-- Admin "we'll set it up for you" drafts. Nothing goes live until the venue accepts.
create table if not exists public.venue_drafts (
  id uuid primary key default gen_random_uuid(), venue_id bigint not null references public.venues(id) on delete cascade,
  created_by uuid not null references auth.users(id), payload jsonb not null,
  status text not null default 'draft' check (status in ('draft','accepted','declined')),
  created_at timestamptz not null default now(), decided_by uuid references auth.users(id), decided_at timestamptz);
create unique index if not exists venue_drafts_one_open on public.venue_drafts (venue_id) where status = 'draft';
alter table public.venue_drafts enable row level security;
drop policy if exists drafts_read on public.venue_drafts;
create policy drafts_read on public.venue_drafts for select to authenticated using (private.is_admin() or private.is_venue_staff(venue_id));

create or replace function public.admin_save_draft(p_venue bigint, p_payload jsonb) returns uuid language plpgsql security definer set search_path = 'public' as $$
declare i uuid;
begin
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  if not (select is_test from venues where id = p_venue) then raise exception 'TEST venues only' using errcode = '42501'; end if;
  update venue_drafts set payload = p_payload, created_by = auth.uid(), created_at = now() where venue_id = p_venue and status = 'draft' returning id into i;
  if i is null then insert into venue_drafts (venue_id, created_by, payload) values (p_venue, auth.uid(), p_payload) returning id into i; end if;
  return i;
end $$;

create or replace function public.decide_draft(p_draft uuid, p_accept boolean) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare d venue_drafts;
begin
  select * into d from venue_drafts where id = p_draft and status = 'draft' for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no open draft'); end if;
  perform private.onb_need_staff(d.venue_id);
  if p_accept then
    perform private.apply_layout(d.venue_id, d.payload);
    update venues set onboarding = private.onb_mark(private.onb_mark(onboarding, 'lakes'), 'prices') where id = d.venue_id;
  end if;
  update venue_drafts set status = case when p_accept then 'accepted' else 'declined' end, decided_by = auth.uid(), decided_at = now() where id = p_draft;
  return jsonb_build_object('ok', true);
end $$;

-- Free diary mode: phone / cash bookings entered by the venue. Same holds_no_overlap + bookings_no_overlap rule as online.
create or replace function public.diary_add_booking(p_swim uuid, p_arrive date, p_depart date, p_name text, p_source text, p_paid_pence int default 0, p_party int default 1)
returns jsonb language plpgsql security definer set search_path = 'public', 'extensions' as $$
declare vid bigint; h uuid; b bookings;
begin
  select venue_id into vid from swims where id = p_swim; perform private.onb_need_staff(vid);
  if p_source not in ('phone','cash','email','walk_in') then return jsonb_build_object('ok', false, 'reason', 'source'); end if;
  if p_depart <= p_arrive or p_arrive < current_date then return jsonb_build_object('ok', false, 'reason', 'dates'); end if;
  if coalesce(trim(p_name),'') = '' then return jsonb_build_object('ok', false, 'reason', 'name'); end if;
  begin
    insert into holds (swim_id, venue_id, nights, kind, status) values (p_swim, vid, daterange(p_arrive, p_depart, '[)'), 'manual', 'converted') returning id into h;
    insert into bookings (hold_id, swim_id, venue_id, source, nights, anglers, party_size, total_pence, paid_now_pence, customer_name, entered_by_venue)
      values (h, p_swim, vid, p_source, daterange(p_arrive, p_depart, '[)'), 1, greatest(1, least(20, coalesce(p_party, 1))), greatest(0, coalesce(p_paid_pence, 0)), greatest(0, coalesce(p_paid_pence, 0)), left(trim(p_name), 80), true)
      returning * into b;
  exception when exclusion_violation then return jsonb_build_object('ok', false, 'reason', 'overlap'); end;
  return jsonb_build_object('ok', true, 'booking_id', b.id, 'ref', b.ref);
end $$;

-- Outbox: messages are only WRITTEN here. sent_at must stay null, so nothing can be marked sent; no sender exists.
create table if not exists public.message_outbox (
  id uuid primary key default gen_random_uuid(), booking_id uuid not null references public.bookings(id) on delete cascade,
  venue_id bigint not null, to_user uuid, kind text not null check (kind in ('confirmation','reminder','cancellation')),
  channel text not null default 'email' check (channel in ('email')), subject text not null, body text not null,
  send_after timestamptz not null default now(), void boolean not null default false,
  sent_at timestamptz check (sent_at is null), created_at timestamptz not null default now(), unique (booking_id, kind));
alter table public.message_outbox enable row level security;
drop policy if exists outbox_read on public.message_outbox;
create policy outbox_read on public.message_outbox for select to authenticated using (to_user = auth.uid() or private.is_venue_staff(venue_id));

create or replace function private.outbox_on_booking() returns trigger language plpgsql security definer set search_path = 'public' as $$
declare v venues; sw text; a date; d date; dt text;
begin
  if new.user_id is null then return null; end if;  -- phone/cash diary bookings have no angler account to message
  select * into v from venues where id = new.venue_id; select name into sw from swims where id = new.swim_id;
  a := lower(new.nights); d := upper(new.nights); dt := to_char(a, 'FMDy FMDD FMMon YYYY') || ' to ' || to_char(d, 'FMDy FMDD FMMon YYYY');
  if tg_op = 'INSERT' and new.status = 'confirmed' then
    insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body) values (new.id, new.venue_id, new.user_id, 'confirmation',
      'Booking confirmed: ' || v.name || ' (' || new.ref || ')',
      'Your swim ' || sw || ' at ' || v.name || ' is booked, ' || dt || '. Arrive from 12:00, leave by 11:00. Paid now £' || to_char(new.paid_now_pence / 100.0, 'FM999990.00') ||
      '. Free cancellation up to ' || v.cancel_free_days || ' days before arrival. Ref ' || new.ref || '.') on conflict do nothing;
    insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body, send_after) values (new.id, new.venue_id, new.user_id, 'reminder',
      'Reminder: ' || v.name || ' on ' || to_char(a, 'FMDy FMDD FMMon'),
      'See you soon. Swim ' || sw || ' at ' || v.name || ', ' || dt || '. Arrive from 12:00. Ref ' || new.ref || '.',
      greatest(now(), ((a - 2)::timestamp + time '09:00') at time zone 'Europe/London')) on conflict do nothing;
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    update message_outbox set void = true where booking_id = new.id and kind = 'reminder';
    insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body) values (new.id, new.venue_id, new.user_id, 'cancellation',
      'Booking cancelled: ' || v.name || ' (' || new.ref || ')', 'Your booking for ' || sw || ', ' || dt || ' is cancelled.') on conflict do nothing;
  end if;
  return null;
end $$;
drop trigger if exists bookings_outbox on public.bookings;
create trigger bookings_outbox after insert or update of status on public.bookings for each row execute function private.outbox_on_booking();

-- Test helper: reset the onboarding venue (admins only, venue 900010 only).
create or replace function public.test_reset_onboarding() returns void language plpgsql security definer set search_path = 'public' as $$
begin
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  delete from bookings where venue_id = 900010; delete from holds where venue_id = 900010; delete from prices where venue_id = 900010;
  delete from swims where venue_id = 900010; delete from lakes where venue_id = 900010; delete from venue_drafts where venue_id = 900010;
  delete from venue_payouts where venue_id = 900010; delete from venue_staff where venue_id = 900010;
  update venues set onboarding = '{}', bookable = false, diary_mode = false, claimed_by = null, deposit_percent = null, cancel_free_days = 7, cancel_after = 'deposit_kept' where id = 900010;
end $$;

do $$ declare f text; begin
  foreach f in array array['am_i_admin()','claim_test_venue(bigint)','onb_stripe_stub(bigint)','onb_save_lakes(bigint,jsonb)','onb_save_prices(bigint,jsonb,integer)',
    'onb_save_policy(bigint,integer,text)','onb_finish(bigint,boolean)','admin_save_draft(bigint,jsonb)','decide_draft(uuid,boolean)',
    'diary_add_booking(uuid,date,date,text,text,integer,integer)','test_reset_onboarding()'] loop
    execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop;
  revoke execute on function private.apply_layout(bigint,jsonb) from public, anon, authenticated;
end $$;
