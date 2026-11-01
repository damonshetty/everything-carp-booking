-- 020 (review b54987c M2, M3, S1, S3, S4). TEST project only.

-- ===== M2: claims stay pending until verified (admin check, or a code to the venue's PUBLISHED contact). =====
create table if not exists public.venue_claims (
  id uuid primary key default gen_random_uuid(), venue_id bigint not null references public.venues(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  method text check (method in ('admin','code')), code_hash text, code_expires_at timestamptz, codes_sent int not null default 0, attempts int not null default 0,
  created_at timestamptz not null default now(), decided_at timestamptz, decided_by uuid, note text);
create unique index if not exists venue_claims_one_pending on public.venue_claims (venue_id, user_id) where status = 'pending';
alter table public.venue_claims enable row level security;
drop policy if exists claims_read on public.venue_claims;
create policy claims_read on public.venue_claims for select to authenticated using (user_id = auth.uid() or private.is_admin());
revoke insert, update, delete on public.venue_claims from anon, authenticated;
-- hide the code hash from clients: column-level select only
revoke select on public.venue_claims from anon, authenticated;
grant select (id, venue_id, user_id, status, method, code_expires_at, codes_sent, attempts, created_at, decided_at, decided_by, note) on public.venue_claims to authenticated;

-- Audit log: who claimed, who decided, when.
create table if not exists public.venue_claim_log (
  id bigserial primary key, claim_id uuid not null references public.venue_claims(id) on delete cascade, venue_id bigint not null,
  actor uuid, action text not null, at timestamptz not null default now(), detail jsonb);
alter table public.venue_claim_log enable row level security;
drop policy if exists claim_log_read on public.venue_claim_log;
create policy claim_log_read on public.venue_claim_log for select to authenticated using (private.is_admin());
revoke insert, update, delete on public.venue_claim_log from anon, authenticated;

-- Code outbox: STUB. Rows addressed to the venue's published contact. Never sent (CHECK), admins can read.
create table if not exists public.claim_code_outbox (
  id bigserial primary key, claim_id uuid not null references public.venue_claims(id) on delete cascade, venue_id bigint not null,
  to_contact text not null, body text not null, created_at timestamptz not null default now(), sent_at timestamptz check (sent_at is null));
alter table public.claim_code_outbox enable row level security;
drop policy if exists claim_outbox_read on public.claim_code_outbox;
create policy claim_outbox_read on public.claim_code_outbox for select to authenticated using (private.is_admin());
revoke insert, update, delete on public.claim_code_outbox from anon, authenticated;

create or replace function private.claim_log(c uuid, v bigint, a text, d jsonb default null) returns void language sql security definer set search_path = '' as
$$ insert into public.venue_claim_log (claim_id, venue_id, actor, action, detail) values (c, v, auth.uid(), a, d) $$;

create or replace function public.claim_test_venue(p_venue bigint) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare v venues; c venue_claims;
begin
  if auth.uid() is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into v from venues where id = p_venue for update;
  if not found or not v.is_test then raise exception 'only TEST venues can be claimed in this build' using errcode = '42501'; end if;
  if v.claimed_by is not null and v.claimed_by <> auth.uid() then return jsonb_build_object('ok', false, 'reason', 'already_claimed'); end if;
  if v.claimed_by = auth.uid() then return jsonb_build_object('ok', true, 'status', 'approved'); end if;
  select * into c from venue_claims where venue_id = p_venue and user_id = auth.uid() and status = 'pending';
  if not found then insert into venue_claims (venue_id, user_id) values (p_venue, auth.uid()) returning * into c; perform private.claim_log(c.id, p_venue, 'claimed'); end if;
  return jsonb_build_object('ok', true, 'status', 'pending', 'claim_id', c.id);  -- no staff row, no claimed_by, nothing public changes
end $$;

create or replace function private.approve_claim(p_claim uuid, p_method text) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare c venue_claims; v venues; existing text; v_note text := null;
begin
  select * into c from venue_claims where id = p_claim and status = 'pending' for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_pending'); end if;
  select * into v from venues where id = c.venue_id for update;
  if v.claimed_by is not null and v.claimed_by <> c.user_id then
    update venue_claims set status = 'rejected', decided_at = now(), decided_by = auth.uid(), note = 'already_claimed' where id = p_claim;
    perform private.claim_log(p_claim, c.venue_id, 'rejected', '{"reason":"already_claimed"}'); return jsonb_build_object('ok', false, 'reason', 'already_claimed'); end if;
  select role into existing from venue_staff where venue_id = c.venue_id and user_id = c.user_id;
  if existing is null then insert into venue_staff (venue_id, user_id, role) values (c.venue_id, c.user_id, 'owner');
  elsif existing <> 'owner' then v_note := 'existing_staff_role_kept'; end if;  -- never upgrade existing staff to owner automatically
  update venues set claimed_by = c.user_id, onboarding = private.onb_mark(onboarding, 'claim') where id = c.venue_id;
  update venue_claims set status = 'approved', method = p_method, decided_at = now(), decided_by = auth.uid(), note = v_note, code_hash = null where id = p_claim;
  perform private.claim_log(p_claim, c.venue_id, 'approved', jsonb_build_object('method', p_method, 'note', v_note));
  return jsonb_build_object('ok', true, 'note', v_note);
end $$;

create or replace function public.admin_decide_claim(p_claim uuid, p_approve boolean) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare c venue_claims;
begin
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  if p_approve then return private.approve_claim(p_claim, 'admin'); end if;
  update venue_claims set status = 'rejected', decided_at = now(), decided_by = auth.uid(), code_hash = null where id = p_claim and status = 'pending' returning * into c;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_pending'); end if;
  perform private.claim_log(p_claim, c.venue_id, 'rejected'); return jsonb_build_object('ok', true);
end $$;

-- Code route (STUB): writes the code to claim_code_outbox for the venue's PUBLISHED phone. Nothing is sent.
create or replace function public.request_claim_code(p_claim uuid) returns jsonb language plpgsql security definer set search_path = 'public', 'extensions' as $$
declare c venue_claims; v venues; code text;
begin
  select * into c from venue_claims where id = p_claim and user_id = auth.uid() and status = 'pending' for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_pending'); end if;
  select * into v from venues where id = c.venue_id;
  if coalesce(v.phone_display, '') = '' then return jsonb_build_object('ok', false, 'reason', 'no_published_contact'); end if;
  if c.codes_sent >= 3 then return jsonb_build_object('ok', false, 'reason', 'too_many_codes'); end if;
  code := lpad((floor(random() * 1000000))::int::text, 6, '0');
  update venue_claims set code_hash = encode(digest(p_claim::text || ':' || code, 'sha256'), 'hex'), code_expires_at = now() + interval '30 minutes',
    codes_sent = codes_sent + 1, attempts = 0 where id = p_claim;
  insert into claim_code_outbox (claim_id, venue_id, to_contact, body) values (p_claim, c.venue_id, v.phone_display,
    'Everything Carp: someone asked to manage ' || v.name || '. If that is you, the code is ' || code || '. It lasts 30 minutes.');
  perform private.claim_log(p_claim, c.venue_id, 'code_requested', jsonb_build_object('to', v.phone_display));
  return jsonb_build_object('ok', true, 'to', v.phone_display);
end $$;

create or replace function public.verify_claim_code(p_claim uuid, p_code text) returns jsonb language plpgsql security definer set search_path = 'public', 'extensions' as $$
declare c venue_claims;
begin
  select * into c from venue_claims where id = p_claim and user_id = auth.uid() and status = 'pending' for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'not_pending'); end if;
  if c.code_hash is null or c.code_expires_at < now() then return jsonb_build_object('ok', false, 'reason', 'no_code'); end if;
  if c.attempts >= 5 then return jsonb_build_object('ok', false, 'reason', 'too_many_attempts'); end if;
  if encode(digest(p_claim::text || ':' || trim(p_code), 'sha256'), 'hex') <> c.code_hash then
    update venue_claims set attempts = attempts + 1 where id = p_claim; perform private.claim_log(p_claim, c.venue_id, 'code_wrong');
    return jsonb_build_object('ok', false, 'reason', 'wrong_code'); end if;
  return private.approve_claim(p_claim, 'code');
end $$;

-- ===== M3: online booking only when payments are enabled and there is at least one swim and one price. =====
create or replace function private.venue_ready(p_venue bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.venue_payouts where venue_id = p_venue and charges_enabled)
     and exists (select 1 from public.swims where venue_id = p_venue)
     and exists (select 1 from public.prices where venue_id = p_venue) $$;
-- Existing TEST fixtures 900001/2/4: a clearly fake, charges-enabled test payout row so they stay bookable in the test copy.
insert into public.venue_payouts (venue_id, stripe_account_id, charges_enabled)
  select id, 'acct_TEST_FIXTURE_' || id, true from public.venues where is_test and bookable and id <> 900010
  on conflict (venue_id) do nothing;
create or replace function private.venues_bookable_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.bookable and not private.venue_ready(new.id) then
    raise exception 'venue % cannot be bookable: needs payments enabled, at least one swim and a price', new.id using errcode = '23514'; end if;
  return new;
end $$;
drop trigger if exists venues_bookable_guard on public.venues;
create trigger venues_bookable_guard before insert or update of bookable on public.venues for each row execute function private.venues_bookable_guard();
create or replace function private.venues_recheck_bookable() returns trigger language plpgsql security definer set search_path = '' as $$
declare vid bigint := coalesce(case when tg_op = 'DELETE' then old.venue_id else new.venue_id end, 0);
begin
  update public.venues set bookable = false where id = vid and bookable and not private.venue_ready(vid); return null;
end $$;
drop trigger if exists payouts_recheck on public.venue_payouts; drop trigger if exists swims_recheck on public.swims; drop trigger if exists prices_recheck on public.prices;
create trigger payouts_recheck after update or delete on public.venue_payouts for each row execute function private.venues_recheck_bookable();
create trigger swims_recheck after delete on public.swims for each row execute function private.venues_recheck_bookable();
create trigger prices_recheck after delete on public.prices for each row execute function private.venues_recheck_bookable();

create or replace function public.onb_finish(p_venue bigint, p_online boolean) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare d jsonb; miss text[];
begin perform private.onb_need_staff(p_venue);
  select coalesce(onboarding->'done','[]') into d from venues where id = p_venue;
  select array_agg(x) into miss from unnest(array['claim','lakes','prices','policy'] || case when p_online then array['stripe'] else '{}'::text[] end) x where not d ? x;
  if miss is not null then return jsonb_build_object('ok', false, 'reason', 'missing', 'missing', to_jsonb(miss)); end if;
  if p_online and not private.venue_ready(p_venue) then return jsonb_build_object('ok', false, 'reason', 'payments_not_enabled'); end if;
  update venues set bookable = p_online and is_test, diary_mode = not p_online,
    onboarding = onboarding || jsonb_build_object('finished_at', now(), 'mode', case when p_online then 'online' else 'diary' end) where id = p_venue;
  return jsonb_build_object('ok', true);
end $$;

-- ===== S1: drafts need an official source URL and the date it was checked. =====
alter table public.venue_drafts add column if not exists source_url text, add column if not exists checked_at date;
drop function if exists public.admin_save_draft(bigint, jsonb);
create or replace function public.admin_save_draft(p_venue bigint, p_payload jsonb, p_source_url text, p_checked_at date) returns uuid language plpgsql security definer set search_path = 'public' as $$
declare i uuid;
begin
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  if not (select is_test from venues where id = p_venue) then raise exception 'TEST venues only' using errcode = '42501'; end if;
  if coalesce(p_source_url, '') !~* '^https?://[^ ]+\.[^ ]+' then raise exception 'source_url (the venue''s own website or social page) is required' using errcode = '22023'; end if;
  if p_checked_at is null or p_checked_at > current_date then raise exception 'checked_at is required and cannot be in the future' using errcode = '22023'; end if;
  update venue_drafts set payload = p_payload, source_url = p_source_url, checked_at = p_checked_at, created_by = auth.uid(), created_at = now()
   where venue_id = p_venue and status = 'draft' returning id into i;
  if i is null then insert into venue_drafts (venue_id, created_by, payload, source_url, checked_at) values (p_venue, auth.uid(), p_payload, p_source_url, p_checked_at) returning id into i; end if;
  return i;
end $$;

-- ===== S3: outbox texts use each venue's arrive/leave times. =====
create or replace function private.outbox_on_booking() returns trigger language plpgsql security definer set search_path = 'public' as $$
declare v venues; sw text; a date; d date; dt text; af text; lb text;
begin
  if new.user_id is null then return null; end if;  -- phone/cash diary bookings have no angler account to message
  select * into v from venues where id = new.venue_id; select name into sw from swims where id = new.swim_id;
  af := coalesce(nullif(v.data->>'arrive_from', ''), '12:00'); lb := coalesce(nullif(v.data->>'leave_by', ''), '11:00');
  a := lower(new.nights); d := upper(new.nights); dt := to_char(a, 'FMDy FMDD FMMon YYYY') || ' to ' || to_char(d, 'FMDy FMDD FMMon YYYY');
  if tg_op = 'INSERT' and new.status = 'confirmed' then
    insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body) values (new.id, new.venue_id, new.user_id, 'confirmation',
      'Booking confirmed: ' || v.name || ' (' || new.ref || ')',
      'Your swim ' || sw || ' at ' || v.name || ' is booked, ' || dt || '. Arrive from ' || af || ', leave by ' || lb || '. Paid now £' || to_char(new.paid_now_pence / 100.0, 'FM999990.00') ||
      '. Free cancellation up to ' || v.cancel_free_days || ' days before arrival. Ref ' || new.ref || '.') on conflict do nothing;
    insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body, send_after) values (new.id, new.venue_id, new.user_id, 'reminder',
      'Reminder: ' || v.name || ' on ' || to_char(a, 'FMDy FMDD FMMon'),
      'See you soon. Swim ' || sw || ' at ' || v.name || ', ' || dt || '. Arrive from ' || af || ', leave by ' || lb || '. Ref ' || new.ref || '.',
      greatest(now(), ((a - 2)::timestamp + time '09:00') at time zone 'Europe/London')) on conflict do nothing;
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    update message_outbox set void = true where booking_id = new.id and kind = 'reminder';
    insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body) values (new.id, new.venue_id, new.user_id, 'cancellation',
      'Booking cancelled: ' || v.name || ' (' || new.ref || ')', 'Your booking for ' || sw || ', ' || dt || ' is cancelled.') on conflict do nothing;
  end if;
  return null;
end $$;

-- ===== S4: retention helper for names typed by staff (PROPOSAL: not scheduled; the retention period is Damon's decision). =====
create or replace function private.purge_diary_names(p_months int default 12) returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.bookings set customer_name = null where entered_by_venue and customer_name is not null
     and upper(nights) < current_date - make_interval(months => p_months); get diagnostics n = row_count; return n;
end $$;
revoke execute on function private.purge_diary_names(int) from public, anon, authenticated;

-- Reset helper also clears claims for the onboarding venue.
create or replace function public.test_reset_onboarding() returns void language plpgsql security definer set search_path = 'public' as $$
begin
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  delete from bookings where venue_id = 900010; delete from holds where venue_id = 900010; delete from prices where venue_id = 900010;
  delete from swims where venue_id = 900010; delete from lakes where venue_id = 900010; delete from venue_drafts where venue_id = 900010;
  delete from venue_payouts where venue_id = 900010; delete from venue_staff where venue_id = 900010; delete from venue_claims where venue_id = 900010;
  update venues set onboarding = '{}', bookable = false, diary_mode = false, claimed_by = null, deposit_percent = null, cancel_free_days = 7, cancel_after = 'deposit_kept' where id = 900010;
end $$;

do $$ declare f text; begin
  foreach f in array array['claim_test_venue(bigint)','admin_decide_claim(uuid,boolean)','request_claim_code(uuid)','verify_claim_code(uuid,text)',
    'onb_finish(bigint,boolean)','admin_save_draft(bigint,jsonb,text,date)','test_reset_onboarding()'] loop
    execute format('revoke execute on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f); end loop;
  revoke execute on function private.approve_claim(uuid,text) from public, anon, authenticated;
  revoke execute on function private.claim_log(uuid,bigint,text,jsonb) from public, anon, authenticated;
end $$;
