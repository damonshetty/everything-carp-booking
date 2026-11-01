import json,re,csv,collections
d=json.load(open('/workspace/booking-handoff/venues.json'));V=d['venues']
PRIV={'phone','email','location_notes','research_notes','data_gaps','source_urls','source_type','source_official','venue_id','pin_source','coords_source','nearby_towns','onsite_sources','hot_tub_source','lake_exclusive_source','winter_source','winter_until','submit_ip','_search_title','featured','mapview','mapzoom','_ukfd_owner_id','_ukfd_prev_author','_ukfd_fr_hash'}
def keys(o,p=''):
  for k,v in o.items():
    yield p+k
    if isinstance(v,dict): yield from keys(v,p+k+'.')
allk=collections.Counter(k for v in V for k in keys(v))
print('declared count',d['count'],'actual',len(V),'unique ids',len({v['id'] for v in V}),'unique slugs',len({v['slug'] for v in V}))
ll=[v for v in V if v.get('lat') is not None and v.get('lng') is not None]
print('lat/lng',len(ll)); bad=[v['slug'] for v in ll if not(49<v['lat']<61.5 and -8.7<v['lng']<2.1)]; print('coords outside UK',len(bad),bad[:10])
pr=[v for v in V if any(x is not None for x in v['prices_gbp'].values())]; print('any price',len(pr))
z=[(v['slug'],k) for v in V for k,x in v['prices_gbp'].items() if x is not None and x<=0]; print('zero/neg prices',len(z),z[:5])
print('night_fishing values',collections.Counter(str(v.get('night_fishing')).lower() for v in V).most_common(8))
print('night_fishing_filter',collections.Counter(str(v.get('night_fishing_filter')) for v in V).most_common())
nn=[v['slug'] for v in V if str(v.get('night_fishing')).lower()=='no' and any(v['prices_gbp'][k] for k in('night_session','night_24h','night_48h'))]; print('night price but night=no',len(nn))
mism=[v['slug'] for v in V if str(v.get('night_fishing')).lower() in('yes','no') and v.get('night_fishing_filter') and str(v['night_fishing']).lower()!=str(v['night_fishing_filter']).lower()]; print('night vs filter mismatch',len(mism),mism[:5])
print('private keys present',[k for k in allk if k.split('.')[-1] in PRIV])
print('trout venue_type present',sum(v.get('venue_type')=='trout_fishery' for v in V),'trout-fishery cat',sum('trout-fishery' in (v.get('categories') or []) for v in V))
print('status!=? ', collections.Counter((v.get('status_badge') or {}).get('label') for v in V))
print('localhost urls',sum('127.0.0.1' in (v.get('url') or '') for v in V))
txt=json.dumps(V)
ph=re.findall(r'(?:\+44\s?7\d{3}|\b07\d{3})\s?\d{3}\s?\d{3}\b',txt); em=re.findall(r'[\w.+-]+@[\w-]+\.[\w.]+',txt)
print('phone-like in text',len(ph),ph[:5]); print('emails in text',len(set(em)),list(set(em))[:8])
rows=list(csv.DictReader(open('/workspace/booking-handoff/venues.csv',encoding='utf-8'))); print('csv rows',len(rows))
print('county != county_field',sum(v.get('county')!=v.get('county_field') for v in V))
print('top-level keys',sorted(k for k in allk if '.' not in k))
