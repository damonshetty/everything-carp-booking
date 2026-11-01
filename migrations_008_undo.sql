-- TEST project only: Undo for staff check-in / mark-paid. Records the pre-mark value so undo restores it.
alter table public.bookings add column if not exists paid_before_mark_pence integer;
create or replace function private.staff_booking(p uuid) returns public.bookings language plpgsql security definer set search_path = public, extensions as $$
declare b bookings; begin
  select * into b from bookings where id = p for update;
  if b.id is null or not private.is_venue_staff(b.venue_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if not exists (select 1 from venues where id = b.venue_id and is_test) then raise exception 'test venues only' using errcode = '42501'; end if;
  if b.status <> 'confirmed' then raise exception 'booking is not confirmed' using errcode = '22023'; end if;
  return b; end $$;
create or replace function public.staff_mark_paid(p_booking_id uuid) returns public.bookings
language plpgsql security definer set search_path = public, extensions as $$
declare b bookings; begin b := private.staff_booking(p_booking_id);
  update bookings set paid_before_mark_pence = coalesce(paid_before_mark_pence, paid_now_pence), paid_now_pence = total_pence where id = b.id returning * into b; return b; end $$;
create or replace function public.staff_undo_mark_paid(p_booking_id uuid) returns public.bookings
language plpgsql security definer set search_path = public, extensions as $$
declare b bookings; begin b := private.staff_booking(p_booking_id);
  if b.paid_before_mark_pence is null then raise exception 'nothing to undo' using errcode = '22023'; end if;
  update bookings set paid_now_pence = paid_before_mark_pence, paid_before_mark_pence = null where id = b.id returning * into b; return b; end $$;
create or replace function public.staff_undo_check_in(p_booking_id uuid) returns public.bookings
language plpgsql security definer set search_path = public, extensions as $$
declare b bookings; begin b := private.staff_booking(p_booking_id);
  update bookings set checked_in_at = null where id = b.id returning * into b; return b; end $$;
revoke execute on function private.staff_booking(uuid) from public, anon, authenticated;
revoke execute on function public.staff_mark_paid(uuid), public.staff_undo_mark_paid(uuid), public.staff_undo_check_in(uuid) from public, anon;
grant execute on function public.staff_mark_paid(uuid), public.staff_undo_mark_paid(uuid), public.staff_undo_check_in(uuid) to authenticated;
