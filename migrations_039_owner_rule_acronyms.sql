-- 039 (TEST): owner rule refinement. Club acronyms in brackets ("(MVAS)") and the "AA" abbreviation are not personal names,
-- so those owners go back into the public listing. Everything else 038 moved stays protected.
create or replace function private.owner_ok(o text, vname text) returns boolean language plpgsql immutable set search_path = '' as $$
declare biz text := '(fisher(y|ies)|angl(ing|ers?)|club|\mAC\M|\mAA\M|associat|societ|\mltd\M|limited|\mplc\M|\mllp\M|council|corporation|trust|estates?\M|farms?\M|lakes?\M|pools?\M|ponds?\M|waters?\M|leisure|holiday|park|consortium|\minn\M|hotel|hospitality|piscatorial|syndicate|partnership|group|carp|canal|river|reservoir|\mmere\M|pits?\M|marina|country|cent(re|er)|resort|lodge|manor|\mhall\M|castle|company|enterprises|services|nature|wildlife|national|district|borough|\mcity\M|county|parish|rspb|environment agency|forest|fishing|sports|\marms\M|\mfarm)';
  p text;
begin
  if o is null or btrim(o) = '' then return true; end if;
  if lower(btrim(o)) = lower(btrim(coalesce(vname, ''))) then return true; end if;
  if o !~* biz then return false; end if;
  for p in select m[1] from regexp_matches(o, '\(([^)]*)\)', 'g') m loop
    if p !~* biz and btrim(p) !~ '^[A-Z][A-Z&.]{1,9}$' then return false; end if;
  end loop;
  return true;
end $$;
update public.venues v set data = v.data || jsonb_build_object('club_or_owner', p.owner_name)
  from public.venue_private_contacts p where p.venue_id = v.id and p.owner_name is not null and private.owner_ok(p.owner_name, v.name);
update public.venue_private_contacts p set owner_name = null,
  review_reason = nullif(array(select r from unnest(p.review_reason) r where r not like 'owner:%'), '{}')
  from public.venues v where p.venue_id = v.id and p.owner_name is not null and v.data->>'club_or_owner' = p.owner_name;
select public.ec_refresh_search();
