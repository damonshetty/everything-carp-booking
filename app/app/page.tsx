'use client';
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { sb, gbp, addDays } from '@/lib/sb'; import { useDirectory } from '@/lib/useDirectory'; import { hitPrice, priceLabel, type Where } from '@shared';
export default function Find() {
  const [vs, setVs] = useState<any[]>([]); const [prices, setPrices] = useState<any[]>([]); const [q, setQ] = useState(''); const [mode, setMode] = useState('all');
  const [arrive, setArrive] = useState(''); const [nights, setNights] = useState(2); const [party, setParty] = useState(1); const [free, setFree] = useState<Record<number, number> | null>(null);
  useEffect(() => { sb().from('venues').select('id,slug,name,town,county,bookable,booking_mode,phone_display,data').eq('is_test', true).order('name').then(r => setVs(r.data || [])); sb().from('prices').select('venue_id,kind,amount_pence').then(r => setPrices(r.data || [])); }, []);
  async function search() { if (!arrive) return setFree(null); const { data } = await sb().rpc('search_free', { p_arrive: arrive, p_depart: addDays(arrive, nights), p_party: party }); setFree(Object.fromEntries((data || []).map((d: any) => [d.venue_id, d.free_swims]))); }
  const [night, setNight] = useState<any>(null); const [online, setOnline] = useState(false); const [near, setNear] = useState<Where | null>(null); const [loc, setLoc] = useState(''); const [bookable, setBookable] = useState(false);
  const dir = useDirectory(q, { mode: mode as any, night, bookOnline: online }, near);
  const nearMe = () => { if (near) return setNear(null); setLoc('Finding you…'); navigator.geolocation.getCurrentPosition(p => { setLoc(''); setNear({ lat: p.coords.latitude, lng: p.coords.longitude, label: 'your location' }); }, () => setLoc('Location is off. Type a postcode instead (e.g. WA1).')); };
  const list = (online || near || night) && !bookable ? [] : vs.filter(v => (!bookable || v.bookable) && (mode === 'all' || v.booking_mode === mode) && (q === '' || (v.name + v.town + v.county + ' test').toLowerCase().includes(q.toLowerCase())) && (free === null || free[v.id]));
  return <><header className="h">Find carp venues</header><main>
    <input data-testid="search" placeholder="Venue, town, county or postcode" value={q} onChange={e => setQ(e.target.value)} />
    <div data-testid="filter-groups">
      <div className="fgroup" data-testid="fgroup-ticket"><small className="flabel">Ticket</small>{[['day_ticket', 'Day ticket'], ['members_only', 'Members only']].map(([k, l]) => <button key={k} data-testid={'mode-' + k} aria-pressed={mode === k} className={'tag' + (mode === k ? ' on' : '')} style={{ border: 0 }} onClick={() => setMode(mode === k ? 'all' : k)}>{l}</button>)}</div>
      <div className="fgroup" data-testid="fgroup-nights"><small className="flabel">Nights</small>{([[null, 'Any'], ['yes', 'Night fishing'], ['no', 'Day only'], ['unknown', 'Unknown']] as const).map(([k, l]) => <button key={String(k)} data-testid={'night-' + (k || 'any')} aria-pressed={night === k} className={'tag' + (night === k ? ' on' : '')} style={{ border: 0 }} onClick={() => setNight(k)}>{l}</button>)}</div>
      <div className="fgroup" data-testid="fgroup-booking"><small className="flabel">Booking</small><button data-testid="filter-bookable" aria-pressed={bookable} className={'tag' + (bookable ? ' on' : '')} style={{ border: 0 }} onClick={() => setBookable(!bookable)}>Bookable</button>
        <button data-testid="book-online" aria-pressed={online} className={'tag' + (online ? ' on' : '')} style={{ border: 0 }} onClick={() => setOnline(!online)}>Books on own site</button></div>
      <button data-testid="near-me" className={'tag' + (near ? ' on' : '')} style={{ border: 0 }} onClick={nearMe}>Near me</button>{loc && <div className="muted">{loc}</div>}</div>
    <div className="card"><b>Available swims for your dates</b><div className="row"><input type="date" aria-label="Arrival date" data-testid="search-arrive" value={arrive} onChange={e => setArrive(e.target.value)} />
      <select aria-label="Number of nights" value={nights} onChange={e => setNights(+e.target.value)}>{[1, 2, 3, 4, 7].map(n => <option key={n} value={n}>{n} night{n > 1 ? 's' : ''}</option>)}</select>
      <select aria-label="Number of anglers" data-testid="search-party" value={party} onChange={e => setParty(+e.target.value)}>{[1, 2, 3, 4].map(n => <option key={n} value={n}>{n} angler{n > 1 ? 's' : ''}</option>)}</select></div>
      <button className="btn sec" data-testid="search-go" onClick={search}>Search available swims</button>{free && <button className="tag" style={{ border: 0 }} onClick={() => { setFree(null); setArrive(''); }}>Clear dates</button>}</div>
    {(list.length > 0 || bookable) && <div className="muted" data-testid="list-count">{list.length} {bookable ? 'bookable ' : ''}TEST venue{list.length !== 1 && 's'} (fake test data)</div>}
    {list.map(v => { const pn = (k: string) => { const r = prices.filter(p => p.venue_id === v.id && p.kind === k && p.amount_pence != null).map(p => p.amount_pence); return r.length ? Math.min(...r) / 100 : null; }; return <div key={v.id} className="card" data-testid={'venue-' + v.slug}><Link href={'/venue/' + v.slug} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}><b>{v.name}</b><div className="muted">{v.town}, {v.county}</div><div data-testid="card-price">{priceLabel(pn('day'), pn('night'))}</div>
        <span className="tag">{v.booking_mode === 'members_only' ? 'Members only' : 'Day ticket'}</span>{v.bookable ? <span className="tag on" data-testid="label-bookable">Bookable</span> : <span className="tag" data-testid="label-phone">Book by phone/email</span>}
        {free && <span className="tag on">{free[v.id]} swim{free[v.id] > 1 ? 's' : ''} free</span>}</Link>
        {!v.bookable && (v.phone_display ? <a className="btn sec" data-testid="contact-link" href={'tel:' + String(v.phone_display).replace(/\s/g, '')}>Call {v.phone_display}</a> : <span className="muted" data-testid="contact-none">No phone or email listed yet</span>)}</div>; })}
    {!bookable && <><h3 style={{ margin: '14px 0 2px' }}>Venue directory</h3>
    {dir.dym && <div className="muted" data-testid="did-you-mean">Showing results for “{dir.dym.replace(/\b\w/g, c => c.toUpperCase())}”</div>}
    <div className="muted" data-testid="dir-count">{dir.busy && dir.ms == null ? 'Searching…' : `${dir.total.toLocaleString('en-GB')} venue${dir.total !== 1 ? 's' : ''}${dir.where ? ` near ${dir.where.label}` : ''}${dir.ms != null && process.env.NODE_ENV !== 'production' ? ` · ${dir.ms} ms` : ''}`}</div>
    {dir.err && <div className="card">{dir.err} <button onClick={dir.retry}>Retry</button></div>}
    {dir.hits.map(h => <div key={h.slug} className="card" data-testid={'dir-' + h.slug}><Link href={'/venue/' + h.slug} style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}><b>{h.name}</b>
      <div className="muted">{[h.town, h.county].filter(Boolean).join(', ')}{h.distance_km != null && ` · ${h.distance_km} km`}</div><div>{hitPrice(h)}</div>
      {h.badge_label && <span className="tag on">{h.badge_label}</span>}{h.night === 'Yes' && <span className="tag">Night fishing</span>}<span className="tag">{h.online_url ? 'Book on official site' : 'Book by phone/email'}</span></Link>
      {(h.online_url || h.url) && <a className="btn sec" data-testid="site-link" href={h.online_url || h.url} target="_blank" rel="noopener nofollow">{h.online_url ? 'Book on their site' : 'Contact details on their site'}</a>}</div>)}
    {dir.hits.length < dir.total && <button className="btn sec" data-testid="dir-more" onClick={dir.more}>Show more</button>}</>}
    {bookable && <button className="linkbtn" data-testid="more-phone" onClick={() => setBookable(false)}>Plus {(dir.total + vs.filter(v => !v.bookable).length).toLocaleString('en-GB')} more venues that book by phone or email</button>}
  </main></>;
}
