-- 033 Venue Growth onboarding round 1 (TEST project only). Nothing is sent anywhere.
-- (1) Test clean-up (029 version kept) also cancels diary (phone/cash) bookings the caller entered as venue staff in the far-future range
--     (fixes the stray 2101 diary booking left at test venue 900010), and a one-off cancel of that row.
create or replace function public.test_cleanup_range(p_from date, p_to date) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare nb int; nd int := 0; nh int; nw int;
begin
  perform private.require_test_mode();
  if auth.uid() is null or not exists (select 1 from private.test_users where user_id = auth.uid()) then
    raise exception 'clean-up is only for test accounts' using errcode = '42501'; end if;
  if p_to <= p_from or p_to - p_from > 3700 or p_from < current_date - 30 then raise exception 'bad range'; end if;
  update bookings set status = 'cancelled' where user_id = auth.uid() and status = 'confirmed' and nights && daterange(p_from, p_to, '[)');
  get diagnostics nb = row_count;
  -- diary bookings this staff account entered at a TEST venue: far-future test ranges only (never near-term diary data)
  if p_from >= current_date + 365 then
    update bookings b set status = 'cancelled' where b.user_id is null and b.entered_by_venue and b.status = 'confirmed' and b.nights && daterange(p_from, p_to, '[)')
      and exists (select 1 from venues v where v.id = b.venue_id and v.is_test) and private.is_venue_staff(b.venue_id);
    get diagnostics nd = row_count; end if;
  update holds set status = 'released' where user_id = auth.uid() and status in ('active','converted') and nights && daterange(p_from, p_to, '[)');
  get diagnostics nh = row_count;
  update waitlist set status = 'left' where user_id = auth.uid() and status in ('waiting','notified') and nights && daterange(p_from, p_to, '[)');
  get diagnostics nw = row_count;
  return jsonb_build_object('bookings_cancelled', nb + nd, 'diary_cancelled', nd, 'holds_released', nh, 'waitlist_left', nw);
end $$;
revoke all on function public.test_cleanup_range(date,date) from public, anon;
grant execute on function public.test_cleanup_range(date,date) to authenticated;
update bookings set status = 'cancelled' where venue_id in (select id from venues where is_test) and status = 'confirmed' and lower(nights) >= date '2100-01-01';

-- (2) 'Send us your price list': a paste or a small file, stored for Everything Carp admins to build the draft by hand. No OCR, nothing sent.
create table if not exists public.venue_price_lists (
  id uuid primary key default gen_random_uuid(), venue_id bigint not null references venues(id) on delete cascade, user_id uuid not null default auth.uid(),
  pasted text check (pasted is null or length(pasted) <= 20000), file_name text check (file_name is null or length(file_name) <= 200),
  file_type text, file_b64 text check (file_b64 is null or length(file_b64) <= 2800000), created_at timestamptz not null default now(),
  check (pasted is not null or file_b64 is not null));
alter table public.venue_price_lists enable row level security;
drop policy if exists pl_insert on public.venue_price_lists; drop policy if exists pl_read on public.venue_price_lists;
create policy pl_insert on public.venue_price_lists for insert to authenticated with check (user_id = auth.uid() and private.is_venue_staff(venue_id) and exists (select 1 from venues v where v.id = venue_id and v.is_test));
create policy pl_read on public.venue_price_lists for select to authenticated using (public.am_i_admin() or user_id = auth.uid());
revoke all on public.venue_price_lists from anon; grant select, insert on public.venue_price_lists to authenticated;

-- (3) Tokenised preview of a TEST venue's prefilled booking page: no sign-up needed, admin-made, expires, test venues only.
create table if not exists private.venue_preview_tokens (token text primary key, venue_id bigint not null references venues(id) on delete cascade, created_by uuid, created_at timestamptz not null default now(), expires_at timestamptz not null);
revoke all on private.venue_preview_tokens from public, anon, authenticated;
create or replace function public.admin_make_preview(p_venue bigint) returns text language plpgsql security definer set search_path = 'public' as $$
declare t text := encode(extensions.gen_random_bytes(18), 'hex');
begin perform private.require_test_mode();
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  if not coalesce((select is_test from venues where id = p_venue), false) then raise exception 'TEST venues only' using errcode = '42501'; end if;
  insert into private.venue_preview_tokens (token, venue_id, created_by, expires_at) values (t, p_venue, auth.uid(), now() + interval '14 days'); return t; end $$;
revoke all on function public.admin_make_preview(bigint) from public, anon; grant execute on function public.admin_make_preview(bigint) to authenticated;
create or replace function public.venue_preview(p_token text) returns jsonb language plpgsql stable security definer set search_path = 'public' as $$
declare k private.venue_preview_tokens; v venues; d jsonb;
begin
  if coalesce((select value from private.settings where key='test_mode'),'off') <> 'on' then return jsonb_build_object('ok', false); end if;
  select * into k from private.venue_preview_tokens where token = p_token and expires_at > now(); if not found then return jsonb_build_object('ok', false); end if;
  select * into v from venues where id = k.venue_id and is_test; if not found then return jsonb_build_object('ok', false); end if;
  select payload into d from venue_drafts where venue_id = v.id and status in ('draft','accepted') order by (status = 'draft') desc, created_at desc limit 1;
  return jsonb_build_object('ok', true, 'name', v.name, 'town', v.town, 'county', v.county, 'draft', coalesce(d, '{}'::jsonb),
    'cancel_free_days', v.cancel_free_days, 'cancel_after', v.cancel_after, 'deposit_percent', v.deposit_percent);
end $$;
revoke all on function public.venue_preview(text) from public; grant execute on function public.venue_preview(text) to anon, authenticated;
