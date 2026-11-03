-- 042 (TEST project only): pilot feedback form for venues (Venue Growth idea #6). Nothing is sent anywhere; no outbox rows.
-- Venue staff submit through public.submit_venue_feedback (test_mode guarded, TEST venues only). Staff read their own venue's rows; admins read all.
create table if not exists public.venue_feedback (
  id uuid primary key default gen_random_uuid(), venue_id bigint not null references venues(id) on delete cascade, user_id uuid not null,
  ease smallint not null check (ease between 1 and 5),
  confusing text check (confusing is null or length(confusing) <= 2000),
  missing text check (missing is null or length(missing) <= 2000),
  recommend text not null check (recommend in ('yes','maybe','no')),
  comments text check (comments is null or length(comments) <= 4000),
  created_at timestamptz not null default now());
create index if not exists venue_feedback_venue_idx on public.venue_feedback (venue_id, created_at desc);
alter table public.venue_feedback enable row level security;
drop policy if exists vf_read on public.venue_feedback;
create policy vf_read on public.venue_feedback for select to authenticated using (public.am_i_admin() or private.is_venue_staff(venue_id));
-- no direct insert/update/delete for anyone: writes only via the guarded function below
revoke all on public.venue_feedback from public, anon, authenticated; grant select on public.venue_feedback to authenticated;

create or replace function public.submit_venue_feedback(p_venue bigint, p_ease int, p_confusing text, p_missing text, p_recommend text, p_comments text)
returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare r uuid; nrecent int;
begin
  perform private.require_test_mode();  -- test_mode on AND environment = 'test'
  if auth.uid() is null or not private.is_venue_staff(p_venue) then raise exception 'venue staff only' using errcode = '42501'; end if;
  if not coalesce((select is_test from venues where id = p_venue), false) then raise exception 'TEST venues only' using errcode = '42501'; end if;
  if p_ease is null or p_ease not between 1 and 5 then return jsonb_build_object('ok', false, 'reason', 'ease'); end if;
  if p_recommend is null or p_recommend not in ('yes','maybe','no') then return jsonb_build_object('ok', false, 'reason', 'recommend'); end if;
  if length(coalesce(p_confusing,'')) > 2000 or length(coalesce(p_missing,'')) > 2000 or length(coalesce(p_comments,'')) > 4000 then return jsonb_build_object('ok', false, 'reason', 'too_long'); end if;
  select count(*) into nrecent from venue_feedback where user_id = auth.uid() and created_at > now() - interval '1 hour';
  if nrecent >= 30 then return jsonb_build_object('ok', false, 'reason', 'too_many'); end if;
  insert into venue_feedback (venue_id, user_id, ease, confusing, missing, recommend, comments)
    values (p_venue, auth.uid(), p_ease, nullif(btrim(p_confusing),''), nullif(btrim(p_missing),''), p_recommend, nullif(btrim(p_comments),'')) returning id into r;
  return jsonb_build_object('ok', true, 'id', r);
end $$;
revoke all on function public.submit_venue_feedback(bigint,int,text,text,text,text) from public, anon;
grant execute on function public.submit_venue_feedback(bigint,int,text,text,text,text) to authenticated;
