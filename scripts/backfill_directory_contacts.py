#!/usr/bin/env python3
"""TEST project only. Builds /tmp/backfill_041.sql from the local Carp Directory export (read-only).
Input: /tmp/dbrows.json = [id, slug, name, postcode, booking_mode, booking_type, is_club, prot_street, prot_street2, owner_moved, has_phone]
Phones: commercial fisheries (official_fishery source, walk_up/prebook, not a club water) -> business number ON; clubs/other/unclear -> stored OFF.
Addresses: restored only for commercial fisheries whose protected street equals the directory's official-site street, not house-number style."""
import json, csv, re, collections
rows = json.load(open('/tmp/dbrows.json')); csvr = list(csv.DictReader(open('/workspace/carp-directory.csv')))
norm = lambda a: re.sub(r'[^a-z0-9]', '', (a or '').lower()); q = lambda s: "'" + s.replace("'", "''") + "'"
bys = {x['venue_id']: x for x in csvr}; byn = {(norm(x['post_title']), norm(x['zip'])): x for x in csvr}
house = re.compile(r'^\s*\d+[a-z]?\s+\w+', re.I); okph = re.compile(r'^\+?[0-9 ()]{10,16}$')
out = []; c = collections.Counter()
for (vid, slug, name, pc, bm, bt, club, st, st2, own, hasph) in rows:
  x = bys.get(slug) or byn.get((norm(name), norm(pc)))
  com = x is not None and not club and bt in ('walk_up', 'prebook') and x['source_type'] == 'official_fishery' and x['booking_type'] in ('walk_up', 'prebook')
  p = (x or {}).get('phone', '').strip()
  if p and not hasph:
    # council / Canal & River Trust permit or business lines from their official page: landlines ON; mobiles (possibly volunteers) stay OFF
    cc = x is not None and not club and bt in ('walk_up', 'prebook') and x['source_type'] in ('official_council', 'official_crt') and not re.sub(r'\D', '', p).startswith(('07', '447'))
    on = (com or cc) and bool(okph.match(p)); c['phones_on' if on else 'phones_off'] += 1
    out.append(f"update venues set phone_display = {q(p)}, phone_source = 'official_listing' where id = {vid};")
    if not on: out.append(f"update venues set contact_phone_is_business = false where id = {vid};")
  if st or st2:
    if club:
      c['addr_club_postcode_only'] += 1
      out.append(f"update venue_private_contacts set review_reason = nullif(array(select r from unnest(review_reason) r where r not like 'address:%'), '{{}}') where venue_id = {vid};")
    elif com and norm(x['street']) == norm(st) and norm(x['street2']) == norm(st2) and (x['website'].strip() or x['source_urls'].strip()) and not house.match(st or ''):
      c['addr_restored'] += 1
      out.append(f"update venues set data = data || jsonb_build_object('street', {q(st or '')}, 'street2', {q(st2 or '')}, 'address_kind', 'official_fishery_site') where id = {vid};")
      out.append(f"update venue_private_contacts set street = null, street2 = null, review_reason = nullif(array(select r from unnest(review_reason) r where r not like 'address:%'), '{{}}') where venue_id = {vid};")
    else:
      why = 'house-number style address' if com and house.match(st or '') else ('no match in directory export' if not x else ('street differs from directory record' if com else 'not a commercial-fishery listing (council/CRT/unclear)'))
      c['addr_unclear'] += 1
      out.append(f"update venue_private_contacts set review_reason = array(select r from unnest(review_reason) r where r not like 'address:%') || {q('address: unclear - ' + why)}::text where venue_id = {vid};")
open('/tmp/backfill_041.sql', 'w').write('\n'.join(out)); print(dict(c))
