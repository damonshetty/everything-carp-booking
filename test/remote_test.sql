-- Core overlap checks. Dates are relative (current_date + 700..) so old test holds never collide.
create temp table r (n int, test text, result text) on commit drop;
grant all on r to authenticated, anon;
do $$
declare s1 uuid:='bbbbbbbb-0000-0000-0000-000000000001'; h holds; ok text; ah uuid; xh uuid;
procedure_user text;
begin
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',true);
  h := create_hold(s1,(current_date + 700),(current_date + 702)); ah := h.id; insert into r values (1,'A holds swim1 6-8 Nov',h.status||' '||h.nights);
  perform set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}',true);
  begin h := create_hold(s1,(current_date + 701),(current_date + 703)); insert into r values (2,'B overlapping 7-9 Nov','UNEXPECTED OK');
  exception when others then insert into r values (2,'B overlapping 7-9 Nov','REJECTED '||sqlstate||' '||sqlerrm); end;
  h := create_hold(s1,(current_date + 702),(current_date + 704)); insert into r values (3,'B adjacent 8-10 Nov',h.status||' '||h.nights);
  insert into r select 4,'B sees holds not own',count(*)::text from holds where user_id <> '22222222-2222-2222-2222-222222222222';
  perform set_config('role','postgres',true);
  perform private.confirm_booking(ah,6000,1800,'pi_TEST_fake_'||gen_random_uuid());
  insert into r select 5,'A confirmed booking',status||' fee='||booking_fee_pence from bookings where hold_id = ah;
  insert into holds (swim_id,venue_id,nights,kind) values (s1,900001,daterange(current_date+720,current_date+721),'venue_block') returning id into xh;
  begin insert into bookings (hold_id,swim_id,venue_id,source,nights,total_pence) values (xh,s1,900001,'phone',daterange(current_date+701,current_date+702),0); insert into r values (6,'direct overlapping booking','UNEXPECTED OK');
  exception when others then insert into r values (6,'direct overlapping booking','REJECTED '||sqlstate||' '||left(sqlerrm,60)); end;
  perform set_config('role','authenticated',true);
  perform set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}',true);
  begin insert into holds (swim_id,venue_id,nights,kind) values (s1,900001,daterange(current_date+701,current_date+702),'venue_block'); insert into r values (7,'staff block over booking','UNEXPECTED OK');
  exception when others then insert into r values (7,'staff block over booking','REJECTED '||sqlstate); end;
  insert into holds (swim_id,venue_id,nights,kind) values (s1,900001,daterange(current_date+704,current_date+705),'venue_block'); insert into r values (8,'staff adjacent block 10-11 Nov','OK');
  insert into r select 9,'staff sees venue bookings',case when count(*) filter (where hold_id = ah) = 1 then 'sees test booking' else 'MISSING' end from bookings;
  perform set_config('role','anon',true);
  insert into r select 10,'anon availability',string_agg(state||' '||nights,', ' order by lower(nights)) from swim_availability where swim_id = s1 and nights && daterange(current_date+700, current_date+706);
  begin insert into r select 11,'anon reads holds',count(*)::text from holds; exception when others then insert into r values (11,'anon reads holds','DENIED '||sqlstate); end;
  begin perform create_hold(s1,(current_date + 725),(current_date + 726)); insert into r values (12,'anon create_hold','UNEXPECTED OK'); exception when others then insert into r values (12,'anon create_hold','DENIED '||sqlstate); end;
  perform set_config('role','postgres',true);
  insert into r select 13,'cleanup job fn',private.expire_stale_holds()::text;
end $$;
do $$ begin raise exception 'RESULT: %', (select string_agg(n||':'||result, ' | ' order by n) from r); end $$;
