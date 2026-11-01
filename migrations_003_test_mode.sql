-- TEST MODE ONLY: lets a signed-in angler confirm their own hold without payment. Never ship to production.
create table if not exists private.settings (key text primary key, value text not null);
insert into private.settings values ('test_mode','on') on conflict (key) do nothing;
create or replace function public.test_confirm_booking(p_hold_id uuid)
returns public.bookings language plpgsql security definer set search_path = public, extensions as $$
declare h holds; nights_n int; price int; total int; dep int; b bookings;
begin
  if coalesce((select value from private.settings where key='test_mode'),'off') <> 'on' then
    raise exception 'test mode is off' using errcode='42501'; end if;
  select * into h from holds where id = p_hold_id;
  if not found or h.user_id is distinct from (select auth.uid()) then raise exception 'not your hold' using errcode='42501'; end if;
  if h.status <> 'active' or h.expires_at < now() then raise exception 'hold expired' using errcode='P0001'; end if;
  nights_n := upper(h.nights) - lower(h.nights);
  select coalesce(min(amount_pence),0) into price from prices where venue_id=h.venue_id and kind='night' and (swim_id is null or swim_id=h.swim_id);
  total := price * nights_n;
  dep := ceil(total * coalesce((select deposit_percent from venues where id=h.venue_id),100) / 100.0);
  b := private.confirm_booking(h.id, total, dep, 'TEST_NO_PAYMENT_'||h.id);
  return b;
end $$;
revoke all on function public.test_confirm_booking(uuid) from public, anon;
grant execute on function public.test_confirm_booking(uuid) to authenticated;
-- staff can release (unblock) their own venue blocks via holds_staff_update already; staff need to read lakes/swims (public).
-- Extra fake venues (clearly TEST)
insert into public.venues (id, slug, name, town, county, nation, lat, lng, bookable, deposit_percent, data) values
 (900002,'test-willow-pool','Willow Pool (TEST - not a real venue)','Sampleford','Testshire','England',52.1,-1.2,true,null,'{"test":true,"facilities":["Toilets","Parking"],"rules":"Barbless hooks; unhooking mats (example)"}'),
 (900003,'test-reed-lakes','Reed Lakes (TEST - not a real venue)','Demoville','Exampleshire','England',51.9,-0.9,false,null,'{"test":true,"facilities":["Café"],"rules":"Day tickets only (example)"}'),
 (900004,'test-heron-water','Heron Water (TEST - not a real venue)','Mockbury','Testshire','Wales',52.4,-3.1,true,50,'{"test":true,"facilities":["Showers","Night fishing"],"rules":"Max 2 rods (example)"}')
on conflict (id) do nothing;
update public.venues set lat=52.0, lng=-1.0, data='{"test":true,"facilities":["Toilets","Parking","Night fishing"],"rules":"Barbless hooks; unhooking mats; no braid (example)"}' where id=900001;
insert into public.lakes (id, venue_id, name) values ('aaaaaaaa-0000-0000-0000-000000000002',900002,'Willow Pool (TEST)'),('aaaaaaaa-0000-0000-0000-000000000004',900004,'Heron Lake (TEST)') on conflict do nothing;
insert into public.swims (id, lake_id, venue_id, name) values
 ('bbbbbbbb-0000-0000-0000-000000000021','aaaaaaaa-0000-0000-0000-000000000002',900002,'Peg 1 (TEST)'),
 ('bbbbbbbb-0000-0000-0000-000000000022','aaaaaaaa-0000-0000-0000-000000000002',900002,'Peg 2 (TEST)'),
 ('bbbbbbbb-0000-0000-0000-000000000041','aaaaaaaa-0000-0000-0000-000000000004',900004,'Swim A (TEST)'),
 ('bbbbbbbb-0000-0000-0000-000000000042','aaaaaaaa-0000-0000-0000-000000000004',900004,'Swim B (TEST)') on conflict do nothing;
insert into public.prices (venue_id, kind, amount_pence) select v,k,a from (values (900002,'night',2500),(900004,'night',3500),(900001,'day',1200)) t(v,k,a)
 where not exists (select 1 from public.prices p where p.venue_id=t.v and p.kind=t.k);
