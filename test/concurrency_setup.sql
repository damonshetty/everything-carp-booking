-- Two-session test setup (COMMITS on TEST): A holds swim 2 for +471..+473, B joins, A releases -> B gets the offer.
do $t$ declare ha holds; begin
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub','11111111-1111-1111-1111-111111111111','role','authenticated')::text, true);
  ha := public.create_hold('bbbbbbbb-0000-0000-0000-000000000002', current_date + 471, current_date + 473, 10);
  perform set_config('request.jwt.claims', json_build_object('sub','22222222-2222-2222-2222-222222222222','role','authenticated')::text, true);
  perform public.join_waitlist('bbbbbbbb-0000-0000-0000-000000000002', current_date + 471, current_date + 473);
  perform set_config('role','postgres',true); update holds set status = 'released' where id = ha.id;
end $t$;
select w.id, w.status, h.kind, h.status hold_status from waitlist w left join holds h on h.id = w.offer_hold_id
 where w.swim_id = 'bbbbbbbb-0000-0000-0000-000000000002' and w.nights = daterange(current_date + 471, current_date + 473, '[)') and w.status <> 'left';
