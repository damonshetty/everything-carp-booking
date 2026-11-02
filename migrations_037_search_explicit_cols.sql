-- TEST project: 036 removed anon/authenticated SELECT on venues.phone_display, so search_venues (security invoker) can no longer use v.*.
-- Swap v.* for the columns it actually uses. No behaviour change.
do $$ declare d text := pg_get_functiondef('public.search_venues'::regproc); begin
  if position('select v.*,' in d) = 0 then raise exception 'pattern not found'; end if;
  execute replace(d, 'select v.*,', 'select v.id, v.slug, v.name, v.town, v.county, v.nation, v.postcode, v.lat, v.lng, v.status_badge, v.data, v.commercial_first_rank, v.pc_norm, v.pc_out, v.name_norm, v.place_norm, v.search_doc, v.geog,');
end $$;
