-- 019 two-session deadlock test setup (COMMITS on TEST): venue staff block swims 1 and 2 on two date ranges; B waits on all four.
-- (Staff blocks, because one angler can only hold one swim at a time.)
do $t$ declare s uuid; o int; begin
  foreach s in array array['bbbbbbbb-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002']::uuid[] loop foreach o in array array[491,495] loop
    perform set_config('role','authenticated',true);
    perform set_config('request.jwt.claims', json_build_object('sub','33333333-3333-3333-3333-333333333333','role','authenticated')::text, true);
    insert into holds (swim_id, venue_id, nights, kind, status) values (s, 900001, daterange(current_date + o, current_date + o + 2, '[)'), 'venue_block', 'active');
    perform set_config('request.jwt.claims', json_build_object('sub','22222222-2222-2222-2222-222222222222','role','authenticated')::text, true);
    perform public.join_waitlist(s, current_date + o, current_date + o + 2);
  end loop; end loop;
end $t$;
select h.swim_id, lower(h.nights) - current_date off, h.status, w.status wl from holds h join waitlist w on w.swim_id = h.swim_id and w.nights = h.nights and w.status <> 'left'
 where h.nights && daterange(current_date + 491, current_date + 498) and h.status = 'active' order by 1, 2;
