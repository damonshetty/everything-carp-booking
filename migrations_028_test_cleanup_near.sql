-- 028 (TEST project only): Playwright's global setup also clears the test users' own near-term bookings/holds
-- (files that must use "tomorrow"-style dates). Still test mode only and only the caller's own rows.
create or replace function public.test_cleanup_range(p_from date, p_to date) returns jsonb language plpgsql security definer set search_path = 'public' as $$
declare nb int; nh int;
begin
  if coalesce((select value from private.settings where key='test_mode'),'off') <> 'on' then raise exception 'test mode is off' using errcode='42501'; end if;
  if auth.uid() is null then raise exception 'sign in first' using errcode='42501'; end if;
  if p_to <= p_from or p_to - p_from > 3700 then raise exception 'bad range'; end if;
  update bookings set status = 'cancelled' where user_id = auth.uid() and status = 'confirmed' and nights && daterange(p_from, p_to, '[)');
  get diagnostics nb = row_count;
  update holds set status = 'released' where user_id = auth.uid() and status in ('active','converted') and nights && daterange(p_from, p_to, '[)');
  get diagnostics nh = row_count;
  update waitlist set status = 'left' where user_id = auth.uid() and status in ('waiting','notified') and nights && daterange(p_from, p_to, '[)');
  return jsonb_build_object('bookings_cancelled', nb, 'holds_released', nh);
end $$;
