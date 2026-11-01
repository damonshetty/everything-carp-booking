-- Remove the 019 deadlock test rows (TEST only).
delete from waitlist where swim_id in ('bbbbbbbb-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002') and nights && daterange(current_date + 491, current_date + 498);
delete from holds where swim_id in ('bbbbbbbb-0000-0000-0000-000000000001','bbbbbbbb-0000-0000-0000-000000000002') and nights && daterange(current_date + 491, current_date + 498);
select 'cleaned' r;
