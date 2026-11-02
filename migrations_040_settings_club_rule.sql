-- 040 (TEST): Setup toggle's "club water" flag uses the same rule as public_phone (private.is_club_water).
do $$ declare f text; d text; begin
  foreach f in array array['public.venue_contact_settings(bigint)', 'public.set_public_booking_number(bigint,boolean)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('v.booking_mode::text = ''members_only''' in d) > 0 then
      execute replace(d, 'v.booking_mode::text = ''members_only''', 'private.is_club_water(v.booking_mode::text, v.data)');
    end if;
  end loop;
end $$;
