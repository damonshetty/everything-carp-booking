-- 007: review MUST fixes (TEST project only). Staff check-in / mark-paid, plus example stay info on TEST venues.
alter table public.bookings add column if not exists checked_in_at timestamptz;

-- Staff-only actions. RLS has no staff UPDATE on bookings, so go through narrow definer functions that check staff + TEST venue.
create or replace function public.staff_check_in(p_booking_id uuid) returns public.bookings
language plpgsql security definer set search_path = public, extensions as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking_id for update;
  if b.id is null or not private.is_venue_staff(b.venue_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from venues where id = b.venue_id and is_test) then raise exception 'test venues only' using errcode = '42501'; end if;
  if b.status <> 'confirmed' then raise exception 'booking is not confirmed' using errcode = '22023'; end if;
  update bookings set checked_in_at = coalesce(checked_in_at, now()) where id = b.id returning * into b; return b;
end $$;
create or replace function public.staff_mark_paid(p_booking_id uuid) returns public.bookings
language plpgsql security definer set search_path = public, extensions as $$
declare b bookings;
begin
  select * into b from bookings where id = p_booking_id for update;
  if b.id is null or not private.is_venue_staff(b.venue_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from venues where id = b.venue_id and is_test) then raise exception 'test venues only' using errcode = '42501'; end if;
  if b.status <> 'confirmed' then raise exception 'booking is not confirmed' using errcode = '22023'; end if;
  -- TEST: records "paid at venue" (cash/card on the bank); no money moves here.
  update bookings set paid_now_pence = total_pence where id = b.id returning * into b; return b;
end $$;
revoke execute on function public.staff_check_in(uuid), public.staff_mark_paid(uuid) from public, anon;
grant execute on function public.staff_check_in(uuid), public.staff_mark_paid(uuid) to authenticated;

-- Example stay info on the 4 TEST venues (fake: not real places or numbers).
update public.venues set data = data || jsonb_build_object('arrive_from','12:00','leave_by','11:00','gate_postcode','TE5 7AA (example)','bailiff_phone','01632 960101',
  'rules_list', jsonb_build_array('Barbless hooks only','Unhooking mat and sling required','No braid mainline','Max 3 rods','No fires; gas stoves OK','Take all litter home'), 'example', true) where id = 900001;
update public.venues set data = data || jsonb_build_object('arrive_from','10:00','leave_by','10:00','gate_postcode','TE5 8BB (example)','bailiff_phone','01632 960102',
  'rules_list', jsonb_build_array('Barbless hooks only','Unhooking mat required','Max 2 rods'), 'example', true) where id = 900002;
update public.venues set data = data || jsonb_build_object('arrive_from','07:00','leave_by','19:00','gate_postcode','TE5 9CC (example)','bailiff_phone','01632 960103',
  'rules_list', jsonb_build_array('Day tickets only','Members must carry card'), 'example', true) where id = 900003;
update public.venues set data = data || jsonb_build_object('arrive_from','13:00','leave_by','11:00','gate_postcode','TE6 1DD (example)','bailiff_phone','01632 960104',
  'rules_list', jsonb_build_array('Max 2 rods','Barbless hooks','No keepnets'), 'example', true) where id = 900004;
