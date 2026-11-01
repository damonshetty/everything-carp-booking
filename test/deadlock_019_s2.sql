-- Session 2 (rolled back): release a hold on swim 2 (its trigger takes swim 2's waitlist lock), wait 3 s, then release a hold on swim 1.
-- Session 2 (rolled back): release a hold on swim 2 (takes swim 2 waitlist lock), wait 1.5 s, then release a hold on swim 1 while session 1 still holds swim 1 lock.
do $t$ declare t0 timestamptz := clock_timestamp(); t1 timestamptz; a text; b text; begin
  set constraints all immediate; -- the waitlist trigger is deferred to commit; fire it now so the lock race happens inside this window
  perform pg_sleep(1);
  update holds set status = 'released' where swim_id = 'bbbbbbbb-0000-0000-0000-000000000002' and nights = daterange(current_date + 491, current_date + 493, '[)') and status = 'active';
  perform pg_sleep(1.5); t1 := clock_timestamp();
  update holds set status = 'released' where swim_id = 'bbbbbbbb-0000-0000-0000-000000000001' and nights = daterange(current_date + 495, current_date + 497, '[)') and status = 'active';
  perform pg_sleep(1.5); -- keep this session's locks open while the other one tries
  select status into a from waitlist where swim_id = 'bbbbbbbb-0000-0000-0000-000000000002' and nights = daterange(current_date + 491, current_date + 493, '[)') and status <> 'left';
  select status into b from waitlist where swim_id = 'bbbbbbbb-0000-0000-0000-000000000001' and nights = daterange(current_date + 495, current_date + 497, '[)') and status <> 'left';
  raise exception 'RESULT: s2 first_release_wl=% second_release_wl=% second_release_s=% total_s=%', a, b,
    round(extract(epoch from clock_timestamp() - t1)::numeric - 1.5, 2), round(extract(epoch from clock_timestamp() - t0)::numeric, 1);
end $t$;
