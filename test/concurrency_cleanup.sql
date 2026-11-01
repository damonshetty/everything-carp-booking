-- Cleanup after the two-session test (TEST): remove the block, B leaves, release any leftover holds on those nights.
update holds set status = 'released' where swim_id = 'bbbbbbbb-0000-0000-0000-000000000002' and status = 'active' and nights && daterange(current_date + 471, current_date + 473, '[)');
update waitlist set status = 'left', offer_hold_id = null where swim_id = 'bbbbbbbb-0000-0000-0000-000000000002' and nights = daterange(current_date + 471, current_date + 473, '[)') and status in ('waiting','notified');
select (select count(*) from holds where swim_id = 'bbbbbbbb-0000-0000-0000-000000000002' and status = 'active' and nights && daterange(current_date + 471, current_date + 473, '[)')) active_holds,
       (select count(*) from waitlist where swim_id = 'bbbbbbbb-0000-0000-0000-000000000002' and nights = daterange(current_date + 471, current_date + 473, '[)') and status in ('waiting','notified')) open_entries;
