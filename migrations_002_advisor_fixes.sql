-- Advisor fixes: initplan-friendly auth.uid(), one SELECT policy per table, FK indexes, explicit deny on payment_events
drop policy staff_self on public.venue_staff;
create policy staff_self on public.venue_staff for select to authenticated using (user_id = (select auth.uid()) or private.is_venue_staff(venue_id));
drop policy profile_self on public.profiles;
create policy profile_self on public.profiles for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy holds_own on public.holds;
create policy holds_own on public.holds for select to authenticated using (user_id = (select auth.uid()) or private.is_venue_staff(venue_id));
drop policy bookings_own on public.bookings;
create policy bookings_own on public.bookings for select to authenticated using (user_id = (select auth.uid()) or private.is_venue_staff(venue_id));
do $$ declare t text; begin
  foreach t in array array['lakes','swims','prices'] loop
    execute format('drop policy %1$s_staff on public.%1$s', t);
    execute format('create policy %1$s_staff_ins on public.%1$s for insert to authenticated with check (private.is_venue_staff(venue_id))', t);
    execute format('create policy %1$s_staff_upd on public.%1$s for update to authenticated using (private.is_venue_staff(venue_id)) with check (private.is_venue_staff(venue_id))', t);
    execute format('create policy %1$s_staff_del on public.%1$s for delete to authenticated using (private.is_venue_staff(venue_id))', t);
  end loop; end $$;
create policy payment_events_deny on public.payment_events for select using (false); -- service role only
create index if not exists bookings_user_id_idx on public.bookings (user_id);
create index if not exists bookings_venue_id_idx on public.bookings (venue_id);
create index if not exists holds_user_id_idx on public.holds (user_id);
create index if not exists holds_venue_id_idx on public.holds (venue_id);
create index if not exists lakes_venue_id_idx on public.lakes (venue_id);
create index if not exists prices_swim_id_idx on public.prices (swim_id);
create index if not exists prices_venue_id_idx on public.prices (venue_id);
create index if not exists swims_lake_id_idx on public.swims (lake_id);
create index if not exists swims_venue_id_idx on public.swims (venue_id);
create index if not exists venue_staff_user_id_idx on public.venue_staff (user_id);
