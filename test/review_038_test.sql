-- 038/039 rules (TEST, rolled back by the final exception).
do $$ declare res text := ''; r record; begin
  res := res || 'own_biz=' || private.owner_ok('Marsh View Fishery', 'x') || ' own_person=' || private.owner_ok('John Smith', 'x')
    || ' own_bracket=' || private.owner_ok('Frant Lakes (Paul Bowman)', 'x') || ' own_acronym=' || private.owner_ok('Civil Service Angling Society (CSAS)', 'x') || ' ';
  insert into venues (id, slug, name, is_test, phone_display, phone_source, data) values
    (900091, 't-official', 'T Official', true, '01632 960091', 'official_listing', '{"booking_type":"walk_up","street":"1 Home Road","club_or_owner":"Jane Doe"}'),
    (900092, 't-unverified', 'T Unverified', true, '01632 960092', null, '{"booking_type":"walk_up"}'),
    (900093, 't-club', 'T Club', true, '01632 960093', 'official_listing', '{"booking_type":"members_only"}'),
    (900094, 't-clubhouse', 'T Clubhouse', true, null, null, '{"booking_type":"walk_up","street":"Clubhouse, Mill Lane","address_kind":"official_clubhouse"}');
  for r in select id, contact_phone_is_business b, public_phone pp, data ? 'street' st, data ? 'club_or_owner' ow from venues where id between 900091 and 900094 order by id loop
    res := res || r.id || ':' || r.b || '/' || coalesce(r.pp, '-') || '/st=' || r.st || '/own=' || r.ow || ' '; end loop;
  select street, owner_name, array_length(review_reason, 1) n into r from venue_private_contacts where venue_id = 900091;
  res := res || 'priv=' || coalesce(r.street, '-') || '|' || coalesce(r.owner_name, '-') || '|' || r.n || ' ';
  res := res || 'dir_street_left=' || (select count(*) from venues where not is_test and coalesce(data->>'street','') || coalesce(data->>'street2','') <> '');
  raise exception 'RESULT: %', res;
end $$;
