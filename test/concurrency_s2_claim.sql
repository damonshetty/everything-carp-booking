-- Session 2 (rolled back): B claims while session 1 holds the swim lock. Must wait, not deadlock, then get 'venue_closed'.
do $t$ declare r jsonb; t0 timestamptz := clock_timestamp(); begin
  perform pg_sleep(1);
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims', json_build_object('sub','22222222-2222-2222-2222-222222222222','role','authenticated')::text, true);
  r := public.claim_waitlist((select id from waitlist where user_id = '22222222-2222-2222-2222-222222222222' and swim_id = 'bbbbbbbb-0000-0000-0000-000000000002'
                              and nights = daterange(current_date + 471, current_date + 473, '[)') and status in ('waiting','notified')));
  raise exception 'RESULT: claim=% waited_s=%', r, round(extract(epoch from clock_timestamp() - t0)::numeric, 1);
end $t$;
