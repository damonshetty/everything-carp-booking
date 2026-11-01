\set ON_ERROR_STOP 0
grant select, insert, update on all tables in schema public to authenticated, service_role;
grant select on all tables in schema public to anon;
insert into auth.users values ('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222'),('33333333-3333-3333-3333-333333333333');
insert into venues (id, slug, name, bookable) values (1,'example-lakes-a','Example Lakes A', true);
insert into venue_staff values (1,'33333333-3333-3333-3333-333333333333','owner');
insert into lakes (id, venue_id, name) values ('aaaaaaaa-0000-0000-0000-000000000001',1,'Main');
insert into swims (id, lake_id, venue_id, name) values ('bbbbbbbb-0000-0000-0000-000000000004','aaaaaaaa-0000-0000-0000-000000000001',1,'Swim 4');
\echo '== T1 angler A holds 6-8 Nov (expect OK)'
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select status, nights from create_hold('bbbbbbbb-0000-0000-0000-000000000004','2026-11-06','2026-11-08');
\echo '== T2 angler B overlapping 7-9 Nov (expect FAIL 23P01)'
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select status, nights from create_hold('bbbbbbbb-0000-0000-0000-000000000004','2026-11-07','2026-11-09');
\echo '== T3 angler B adjacent 8-10 Nov (expect OK)'
select status, nights from create_hold('bbbbbbbb-0000-0000-0000-000000000004','2026-11-08','2026-11-10');
reset role;
\echo '== T4 confirm A hold as booking (service role)'
select ref is not null as booked, nights, booking_fee_pence from private.confirm_booking((select id from holds where user_id='11111111-1111-1111-1111-111111111111' and status='active'), 12000, 3600, 'pi_test_1');
\echo '== T5 direct overlapping confirmed booking insert bypassing holds (expect FAIL bookings_no_overlap)'
insert into holds (id, swim_id, venue_id, nights, kind, status) values ('cccccccc-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000004',1,'[2026-11-20,2026-11-22)','manual','released');
insert into bookings (hold_id, swim_id, venue_id, source, nights, total_pence) values ('cccccccc-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000004',1,'phone','[2026-11-07,2026-11-08)',0);
\echo '== T6 staff block overlapping booked 7 Nov (expect FAIL) then adjacent 10-11 Nov (expect OK)'
set role authenticated; set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
insert into holds (swim_id, venue_id, nights, kind) values ('bbbbbbbb-0000-0000-0000-000000000004',1,'[2026-11-07,2026-11-08)','venue_block');
insert into holds (swim_id, venue_id, nights, kind) values ('bbbbbbbb-0000-0000-0000-000000000004',1,'[2026-11-10,2026-11-11)','venue_block');
reset role;
\echo '== T7 expired hold frees the swim: expire B hold, then angler C... (reuse A) takes 8-10 (expect OK)'
update holds set expires_at = now() - interval '1 min' where user_id='22222222-2222-2222-2222-222222222222' and status='active';
set role authenticated; set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
select status, nights from create_hold('bbbbbbbb-0000-0000-0000-000000000004','2026-11-08','2026-11-10');
reset role;
\echo '== T8 RLS: angler B sees own holds only; anon sees availability without user ids'
set role authenticated; set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select count(*) as b_visible_holds_not_own from holds where user_id is distinct from '22222222-2222-2222-2222-222222222222';
select count(*) as b_visible_bookings from bookings;
reset role; set role anon;
select state, nights from swim_availability order by lower(nights);
reset role;
\echo '== T9 cleanup job'
select private.expire_stale_holds();
