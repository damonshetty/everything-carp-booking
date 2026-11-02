-- 036 checks (TEST, rolled back): raw contacts locked from anon/anglers; staff/admin keep their own; toggle default off.
do $t$
declare A uuid := '11111111-1111-1111-1111-111111111111'; S uuid := '33333333-3333-3333-3333-333333333333'; AD uuid := '44444444-4444-4444-4444-444444444444';
  as_user text := 'select set_config(''request.jwt.claims'', json_build_object(''sub'',$1,''role'',''authenticated'')::text, true)'; res text := ''; x text; n int; j jsonb;
begin
  res := res || 'data_clean=' || (not exists (select 1 from venues where data ?| array['bailiff_phone','gate_postcode','secretary_name','secretary_phone'])) || ' ';
  res := res || 'moved=' || (select count(*) from venue_private_contacts where bailiff_phone is not null) || ' ';
  perform set_config('role', 'anon', true);
  begin execute 'select phone_display from venues where id = 900001' into x; res := res || 'anon_raw=READ '; exception when insufficient_privilege then res := res || 'anon_raw_refused '; end;
  begin execute 'select count(*) from venues where id = 900001 and phone_display is not null' into n; res := res || 'anon_filter=READ '; exception when insufficient_privilege then res := res || 'anon_filter_refused '; end;
  begin execute 'select count(*) from venue_private_contacts' into n; res := res || 'anon_private=' || n || ' '; exception when insufficient_privilege then res := res || 'anon_private_refused '; end;
  res := res || 'anon_public=' || (select public_phone from venues where id = 900001) || ' ';
  perform set_config('role', 'authenticated', true); execute as_user using A;
  begin execute 'select phone_display from venues where id = 900001' into x; res := res || 'angler_raw=READ '; exception when insufficient_privilege then res := res || 'angler_raw_refused '; end;
  res := res || 'angler_private=' || (select count(*) from venue_private_contacts) || ' ';
  begin j := public.venue_contact_settings(900001); res := res || 'angler_settings=READ '; exception when others then res := res || 'angler_settings_refused '; end;
  begin j := public.set_public_booking_number(900001, false); res := res || 'angler_toggle=DONE '; exception when others then res := res || 'angler_toggle_refused '; end;
  execute as_user using S;
  res := res || 'staff_own=' || (select count(*) from venue_private_contacts where venue_id = 900001) || ' staff_other=' || (select count(*) from venue_private_contacts where venue_id <> 900001) || ' ';
  j := public.venue_contact_settings(900001); res := res || 'staff_sees=' || (j->>'phone_display') || '/' || (j->>'bailiff_phone') || ' ';
  j := public.set_public_booking_number(900001, false); res := res || 'off_public=' || coalesce(j->>'public_phone', 'null') || ' ';
  j := public.set_public_booking_number(900001, true); res := res || 'on_public=' || coalesce(j->>'public_phone', 'null') || ' ';
  begin j := public.venue_contact_settings(900002); res := res || 'staff_other_settings=READ '; exception when others then res := res || 'staff_other_refused '; end;
  execute as_user using AD; res := res || 'admin_private=' || (select count(*) from venue_private_contacts) || ' ';
  perform set_config('role', 'postgres', true);
  res := res || 'kingfisher_default=' || coalesce((select public_phone from venues where id = 900010), 'null') || ' club_public=' || coalesce((select public_phone from venues where id = 900003), 'null') || ' ';
  update venues set data = data || '{"secretary_name": "Mr X", "secretary_phone": "07700 900222"}' where id = 900002;
  res := res || 'strip_on_write=' || (not ((select data from venues where id = 900002) ? 'secretary_name')) || '/' || (select secretary_phone from venue_private_contacts where venue_id = 900002);
  raise exception 'RESULT: %', res;
end $t$;
