import csv, re, time, json, urllib.robotparser as rp
from urllib.parse import urlparse, urljoin
import requests
from bs4 import BeautifulSoup
UA = 'UKFD-localcheck/1.0 (local directory build; contact: site owner)'
S = requests.Session(); S.headers['User-Agent'] = UA
robots = {}
def allowed(u):
    p = urlparse(u); base = f'{p.scheme}://{p.netloc}'
    if base not in robots:
        r = rp.RobotFileParser()
        try:
            t = S.get(base + '/robots.txt', timeout=15)
            r.parse(t.text.splitlines() if t.status_code == 200 else [])
        except Exception:
            r.parse([])
        robots[base] = r
    return robots[base].can_fetch(UA, u)
def fetch(u):
    if 'facebook.com' in u: return None, 'facebook-skip'
    if not allowed(u): return None, 'robots-blocked'
    time.sleep(1.5)
    try:
        r = S.get(u, timeout=25, allow_redirects=True)
        return r, f'{r.status_code} {r.url}'
    except Exception as e:
        return None, 'ERR ' + type(e).__name__
WORDS = re.compile(r'\b(book now|book online|book a (swim|peg|session)|booking|add to (basket|cart)|basket|checkout|availability|buy (a )?(ticket|permit)|day tickets?|select (a )?date|reserve|pay online|purchase)\b', re.I)
out = []
rows = list(csv.DictReader(open('/workspace/launch/prelaunch/booking-urls.tsv'), delimiter='\t'))
for row in rows:
    b = row['booking_url'].strip(); w = row['website'].strip()
    rec = {'id': row['post_id'], 'slug': row['post_name'], 'type': row['booking_type'], 'website': w, 'booking': b}
    r, st = fetch(b); rec['status'] = st
    if r is not None and r.ok:
        soup = BeautifulSoup(r.text, 'html.parser')
        rec['title'] = (soup.title.string or '').strip()[:100] if soup.title else ''
        txt = soup.get_text(' ', strip=True)
        rec['words'] = sorted(set(m.group(0).lower() for m in WORDS.finditer(txt)))[:10]
        rec['forms'] = len(soup.find_all('form'))
    bd, wd = urlparse(b).netloc.replace('www.', ''), urlparse(w).netloc.replace('www.', '')
    rec['same_domain'] = bd == wd
    if not rec['same_domain']:
        # does the official site link to the provider page/domain?
        r2, st2 = fetch(w); rec['site_status'] = st2
        if r2 is not None and r2.ok:
            s2 = BeautifulSoup(r2.text, 'html.parser')
            links = [urljoin(r2.url, a.get('href', '')) for a in s2.find_all('a')]
            rec['site_links_provider'] = [l for l in links if bd in l][:3]
    out.append(rec); print(json.dumps(rec), flush=True)
json.dump(out, open('/workspace/booking/vet.json', 'w'), indent=1)
