-- Session 1 (COMMITS): venue staff block, then keep the transaction (and its locks) open for 5 s.
do $t$ begin
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub','33333333-3333-3333-3333-333333333333','role','authenticated')::text, true);
  insert into holds (swim_id, venue_id, nights, kind, status) values ('bbbbbbbb-0000-0000-0000-000000000002', 900001, daterange(current_date + 471, current_date + 473, '[)'), 'venue_block', 'active');
  perform pg_sleep(5);
end $t$;
select clock_timestamp() as s1_committed_at;
