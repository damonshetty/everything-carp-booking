import requests, re, sys, time, urllib.robotparser as rp
from urllib.parse import urlparse
from bs4 import BeautifulSoup
UA='UKFD-localcheck/1.0 (local directory build; contact: site owner)'
S=requests.Session(); S.headers['User-Agent']=UA
PAT=re.compile(r'.{0,110}\b(book(ing|ed|s)?|online|basket|cart|checkout|reserve|pay|ticket|permit)\b.{0,110}',re.I)
for u in sys.argv[1:]:
    p=urlparse(u); r0=rp.RobotFileParser()
    try:
        t=S.get(f'{p.scheme}://{p.netloc}/robots.txt',timeout=15,verify=False); r0.parse(t.text.splitlines() if t.ok else [])
    except Exception: r0.parse([])
    if not r0.can_fetch(UA,u): print('==',u,'ROBOTS-BLOCKED'); continue
    time.sleep(1.5)
    try: r=S.get(u,timeout=25,verify=False)
    except Exception as e: print('==',u,'ERR',e); continue
    s=BeautifulSoup(r.text,'html.parser'); txt=s.get_text(' ',strip=True)
    links=[(a.get_text(' ',strip=True)[:40],a.get('href','')[:90]) for a in s.find_all('a') if re.search(r'book|ticket|shop|basket|permit|clubmate|swimbooker|gocatch|fishingbooker',(a.get('href','')+a.get_text()),re.I)]
    print('==',u,r.status_code,r.url,'\n  ctx:',[m.group(0) for m in PAT.finditer(txt)][:6],'\n  links:',links[:10])
