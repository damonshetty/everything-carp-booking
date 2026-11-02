-- 032 (TEST project): booking-builder items 3 and 5. Nothing here sends anything.
-- Item 3: the angler confirmation + reminder already existed in the outbox (018). Changes here:
--   * reminder now due 24 hours before the arrival time (was 09:00 two days before);
--   * every outbox row is category 'transactional' (CHECK): marketing can never be queued here. Transactional messages
--     come only from the angler's OWN booking (bookings.user_id), so they don't depend on marketing consent, and they
--     carry no offers/news. Diary/phone bookings (no account) get none. sent_at stays CHECK (sent_at IS NULL): never sent.
--   * admins can read every outbox row (for the admin outbox page); anglers still see only their own, staff their venue's.
alter table public.message_outbox add column if not exists category text not null default 'transactional';
alter table public.message_outbox drop constraint if exists message_outbox_category_check;
alter table public.message_outbox add constraint message_outbox_category_check check (category = 'transactional');
drop policy if exists outbox_admin on public.message_outbox;
create policy outbox_admin on public.message_outbox for select to authenticated using ((select public.am_i_admin()));

CREATE OR REPLACE FUNCTION private.outbox_on_booking()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
      greatest(now(), ((a::timestamp + case when af ~ '^\d{1,2}:\d{2}$' then af::time else time '12:00' end) at time zone 'Europe/London') - interval '24 hours')) on conflict do nothing;
  elsif tg_op = 'UPDATE' and new.status = 'cancelled' and old.status <> 'cancelled' then
    update message_outbox set void = true where booking_id = new.id and kind = 'reminder';
    insert into message_outbox (booking_id, venue_id, to_user, kind, subject, body) values (new.id, new.venue_id, new.user_id, 'cancellation',
      'Booking cancelled: ' || v.name || ' (' || new.ref || ')', 'Your booking for ' || sw || ', ' || dt || ' is cancelled.') on conflict do nothing;
  end if;
  return null;
end $function$;

-- Item 5: nightly data checks. Results go to private.data_check_runs + ops_alerts; admins read the last run.
create table if not exists private.data_check_runs (id bigint generated always as identity primary key, ran_at timestamptz not null default now(), ok boolean not null, results jsonb not null);
revoke all on table private.data_check_runs from public, anon, authenticated;

-- NOT security definer: it switches to the 'authenticated' role to prove RLS really denies a cross-user read.
-- Run by pg_cron as the owner. Each check is isolated: one failing check is recorded and the others still run.
create or replace function private.run_data_checks() returns jsonb language plpgsql set search_path = 'public' as $$
declare r jsonb := '{}'; ok boolean := true; n int; m int; u uuid; tabs text; fns text; x int; y int;
begin
  -- 1. RLS enabled on every public table
  begin
    select string_agg(c.relname, ', ' order by c.relname), count(*) into tabs, n from pg_class c join pg_namespace s on s.oid = c.relnamespace
      where s.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity;
    r := r || jsonb_build_object('rls_missing', coalesce(tabs, ''));
    if n > 0 then ok := false; perform private.alert('error', 'data_checks', 'RLS is OFF on public table(s): ' || tabs, jsonb_build_object('tables', tabs)); end if;
  exception when others then ok := false; r := r || jsonb_build_object('rls_check_error', sqlerrm); perform private.alert('error', 'data_checks', 'RLS check failed: ' || sqlerrm); end;

  -- 2. SECURITY DEFINER functions in public must pin search_path
  begin
    select string_agg(p.proname, ', ' order by p.proname), count(*) into fns, n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');
    r := r || jsonb_build_object('definer_without_search_path', coalesce(fns, ''));
    if n > 0 then ok := false; perform private.alert('error', 'data_checks', 'SECURITY DEFINER function(s) without search_path: ' || fns); end if;
  exception when others then ok := false; r := r || jsonb_build_object('definer_check_error', sqlerrm); end;

  -- 3. Idempotency: running the anonymiser twice must change nothing the second time (done in a rolled-back block)
  begin
    begin
      x := private.anonymise_old_bookings(current_date); y := private.anonymise_old_bookings(current_date);
      raise exception using errcode = 'P0099', message = 'rollback';
    exception when sqlstate 'P0099' then null; end;
    r := r || jsonb_build_object('anonymise_first', x, 'anonymise_second', y);
    if y <> 0 then ok := false; perform private.alert('error', 'data_checks', 'Anonymiser is not idempotent: second run changed ' || y || ' row(s)'); end if;
  exception when others then ok := false; r := r || jsonb_build_object('idempotency_error', sqlerrm); perform private.alert('error', 'data_checks', 'Idempotency check failed: ' || sqlerrm); end;

  -- 4. Holds: active holds well past expiry (the minute job missed them) are expired now; converted holds need a booking
  begin
    select count(*) into n from holds where status = 'active' and expires_at < now() - interval '10 minutes';
    if n > 0 then perform private.expire_stale_holds();
      select count(*) into m from holds where status = 'active' and expires_at < now() - interval '10 minutes';
      perform private.alert(case when m > 0 then 'error' else 'warning' end, 'data_checks', n || ' expired hold(s) were still active; ' || (n - m) || ' cleared now', jsonb_build_object('found', n, 'left', m));
      if m > 0 then ok := false; end if; end if;
    select count(*) into x from holds h where h.status = 'converted' and not exists (select 1 from bookings b where b.hold_id = h.id);
    r := r || jsonb_build_object('stale_active_holds', n, 'orphaned_converted_holds', x);
    if x > 0 then ok := false; perform private.alert('warning', 'data_checks', x || ' converted hold(s) have no booking'); end if;
  exception when others then ok := false; r := r || jsonb_build_object('holds_error', sqlerrm); end;

  -- 5. RLS really denies a cross-user read: act as a test account and count other people's rows it can see.
  --    Only where test accounts exist (TEST project); elsewhere it's skipped and says so.
  begin
    select user_id into u from private.test_users order by label limit 1;
    if u is null then r := r || jsonb_build_object('cross_user_read', 'skipped (no test accounts)');
    else
      begin
        perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
        perform set_config('role', 'authenticated', true);
        select count(*) into n from bookings b where b.user_id is distinct from u and not private.is_venue_staff(b.venue_id);
        select count(*) into m from message_outbox o where o.to_user is distinct from u and not private.is_venue_staff(o.venue_id) and not public.am_i_admin();
        perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true);
      exception when others then perform set_config('role', 'postgres', true); perform set_config('request.jwt.claims', '', true); raise; end;
      r := r || jsonb_build_object('cross_user_bookings_visible', n, 'cross_user_outbox_visible', m);
      if n + m > 0 then ok := false; perform private.alert('error', 'data_checks', 'RLS leak: a test account can read ' || (n + m) || ' row(s) of other people'); end if;
    end if;
  exception when others then ok := false; r := r || jsonb_build_object('cross_user_error', sqlerrm); perform private.alert('error', 'data_checks', 'Cross-user read check failed: ' || sqlerrm); end;

  insert into private.data_check_runs (ok, results) values (ok, r);
  return r || jsonb_build_object('ok', ok);
end $$;
revoke all on function private.run_data_checks() from public, anon, authenticated;

create or replace function public.data_checks_status() returns table (ran_at timestamptz, ok boolean, results jsonb, stale boolean)
language plpgsql stable security definer set search_path = 'public' as $$
begin
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  return query select x.ran_at, x.ok, x.results, (x.ran_at is null or x.ran_at < now() - interval '36 hours')
    from (select 1) one left join lateral (select * from private.data_check_runs order by id desc limit 1) x on true;
end $$;
revoke all on function public.data_checks_status() from public, anon;
grant execute on function public.data_checks_status() to authenticated;

do $c$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'data-checks-nightly') then perform cron.unschedule('data-checks-nightly'); end if;
    perform cron.schedule('data-checks-nightly', '45 3 * * *', 'select private.run_data_checks()');
  end if;
end $c$;
