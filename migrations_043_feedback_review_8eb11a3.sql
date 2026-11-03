-- 043 (TEST project only): reviewer SHOULDs on 8eb11a3 (pilot feedback).
-- S1 read: admins and the author only (matches "Only the Everything Carp team sees your answers").
drop policy if exists vf_read on public.venue_feedback;
create policy vf_read on public.venue_feedback for select to authenticated using (public.am_i_admin() or user_id = auth.uid());
-- S3: unlink on account deletion; retention period from settings. 12 is a PLACEHOLDER default: Damon's decision.
alter table public.venue_feedback alter column user_id drop not null;
alter table public.venue_feedback drop constraint if exists venue_feedback_user_fk;
alter table public.venue_feedback add constraint venue_feedback_user_fk foreign key (user_id) references auth.users(id) on delete set null;
insert into private.settings (key, value) values ('retention_months_feedback', '12') on conflict (key) do nothing;  -- [DAMON: placeholder]
create or replace function private.retention_other(p_today date default current_date) returns jsonb
language plpgsql security definer set search_path = 'public' as $$
declare r jsonb := '{}'; n int;
  mo int := private.setting_months('retention_months_outbox'); mw int := private.setting_months('retention_months_waitlist');
  mh int := private.setting_months('retention_months_holds'); mc int := private.setting_months('retention_months_claims'); mf int := private.setting_months('retention_months_feedback');
begin
  -- outbox: N months after the stay (or after creation if not tied to a booking)
  delete from message_outbox o where coalesce((select upper(b.nights) from bookings b where b.id = o.booking_id), o.created_at::date) + make_interval(months => mo) <= p_today;
  get diagnostics n = row_count; r := r || jsonb_build_object('outbox_deleted', n);
  -- waitlist: N months after the wanted dates; delete (it only exists for the person)
  delete from waitlist w where upper(w.nights) + make_interval(months => mw) <= p_today;
  get diagnostics n = row_count; r := r || jsonb_build_object('waitlist_deleted', n);
  -- holds: kept for double-booking history, but unlink the person N months after the dates
  update holds set user_id = null where user_id is not null and upper(nights) + make_interval(months => mh) <= p_today;
  get diagnostics n = row_count; r := r || jsonb_build_object('holds_unlinked', n);
  -- claim codes and claim logs (venue contact + who asked): delete after N months; the claim decision itself stays
  delete from claim_code_outbox where created_at::date + make_interval(months => mc) <= p_today;
  get diagnostics n = row_count; r := r || jsonb_build_object('claim_codes_deleted', n);
  delete from venue_claim_log where at::date + make_interval(months => mc) <= p_today;
  get diagnostics n = row_count; r := r || jsonb_build_object('claim_log_deleted', n);
  -- 043: venue pilot feedback: clear the free text and unlink the person N months after it was sent (scores stay). [DAMON: period]
  update venue_feedback set confusing = null, missing = null, comments = null, user_id = null
    where (user_id is not null or confusing is not null or missing is not null or comments is not null) and created_at::date + make_interval(months => mf) <= p_today;
  get diagnostics n = row_count; r := r || jsonb_build_object('feedback_cleared', n);
  return r;
end $$;
revoke all on function private.retention_other(date) from public, anon, authenticated;
-- S2: per-user advisory lock before the rate-limit count. N5: 'too_many' wording lives in the app.
create or replace function public.submit_venue_feedback(p_venue bigint, p_ease int, p_confusing text, p_missing text, p_recommend text, p_comments text)
returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare r uuid; nrecent int;
begin
  perform private.require_test_mode();
  if auth.uid() is null or not private.is_venue_staff(p_venue) then raise exception 'venue staff only' using errcode = '42501'; end if;
  if not coalesce((select is_test from venues where id = p_venue), false) then raise exception 'TEST venues only' using errcode = '42501'; end if;
  if p_ease is null or p_ease not between 1 and 5 then return jsonb_build_object('ok', false, 'reason', 'ease'); end if;
  if p_recommend is null or p_recommend not in ('yes','maybe','no') then return jsonb_build_object('ok', false, 'reason', 'recommend'); end if;
  if length(coalesce(p_confusing,'')) > 2000 or length(coalesce(p_missing,'')) > 2000 or length(coalesce(p_comments,'')) > 4000 then return jsonb_build_object('ok', false, 'reason', 'too_long'); end if;
  perform pg_advisory_xact_lock(hashtext('vf:' || auth.uid()::text));
  select count(*) into nrecent from venue_feedback where user_id = auth.uid() and created_at > now() - interval '1 hour';
  if nrecent >= 30 then return jsonb_build_object('ok', false, 'reason', 'too_many'); end if;
  insert into venue_feedback (venue_id, user_id, ease, confusing, missing, recommend, comments)
    values (p_venue, auth.uid(), p_ease, nullif(btrim(p_confusing),''), nullif(btrim(p_missing),''), p_recommend, nullif(btrim(p_comments),'')) returning id into r;
  return jsonb_build_object('ok', true, 'id', r);
end $$;
revoke all on function public.submit_venue_feedback(bigint,int,text,text,text,text) from public, anon;
grant execute on function public.submit_venue_feedback(bigint,int,text,text,text,text) to authenticated;
