'use client';
// Per-booking arrival info. Shows ONLY what the venue has given us (venue data, swims); anything missing says so. Never invent directions or kit lists.
import { useEffect, useState } from 'react'; import { useParams } from 'next/navigation'; import Link from 'next/link'; import { sb, parseRange } from '@/lib/sb'; import { directionsUrl } from '@shared'; import { VenueContact } from '@/lib/Contact';
const MISSING = "The venue hasn't given us this yet. Call them to check.";
export default function Arrival() {
  const { id } = useParams() as any; const [b, setB] = useState<any>(null); const [swims, setSwims] = useState<any[]>([]); const [err, setErr] = useState('');
  useEffect(() => { sb().from('bookings').select('id,ref,status,nights,swim_id,venue_id,swims(name,lake_id),venues(name,slug,postcode,lat,lng,phone_display,contact_phone_is_business,booking_mode,data)').eq('id', id).single().then(async r => {
    if (r.error || !r.data) return setErr("We couldn't find that booking."); setB(r.data);
    const s = await sb().from('swims').select('id,name,map_x,map_y').eq('lake_id', (r.data as any).swims?.lake_id); setSwims(s.data || []); }); }, [id]);
  if (err) return <><header className="h">Arrival info</header><main><div className="card err" data-testid="arrival-error">{err}</div></main></>;
  if (!b) return <main>Loading…</main>;
  const v = b.venues; const d = v.data || {}; const [a] = parseRange(b.nights); const pc = v.postcode || null; const dirs = directionsUrl(pc, v.lat, v.lng);
  const maps = v.lat != null && v.lng != null ? `https://www.openstreetmap.org/?mlat=${v.lat}&mlon=${v.lng}#map=15/${v.lat}/${v.lng}` : pc ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(pc)}` : null;
  const pins = swims.filter(s => s.map_x != null && s.map_y != null); const rules: string[] = Array.isArray(d.rules_list) ? d.rules_list : d.rules ? [d.rules] : [];
  return <><header className="h">Arrival info</header><main>
    <div className="card"><b>{v.name}</b><div>{b.swims?.name} · arriving {new Date(a + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ref {b.ref}</div>
      <div className="muted">Everything here comes from the venue's own details. If something is missing, we haven't been told it.</div></div>
    <div className="card" data-testid="arrival-times"><b>Times</b>{d.arrive_from || d.leave_by ? <div>{d.arrive_from && <>Arrive from {d.arrive_from}. </>}{d.leave_by && <>Leave by {d.leave_by}.</>}</div> : <div className="muted">{MISSING}</div>}</div>
    <div className="card" data-testid="arrival-directions"><b>Getting there</b>{pc ? <div>Lake postcode: <b data-testid="arrival-postcode">{pc}</b></div> : <div className="muted">{MISSING}</div>}
      {d.directions && <div data-testid="arrival-directions-text">{d.directions}</div>}{dirs && <a className="btn" data-testid="arrival-directions-link" href={dirs} target="_blank" rel="noopener nofollow">Get directions</a>}{maps && <a className="btn sec" data-testid="arrival-map-link" href={maps} target="_blank" rel="noopener nofollow">Open in a map</a>}</div>
    <div className="card" data-testid="arrival-swim-map"><b>Swim map</b>{pins.length ? <svg viewBox="0 0 100 60" width="100%" role="img" aria-label={`Swim map, your swim ${b.swims?.name}`} style={{ background: '#e8f1ec', borderRadius: 8 }}>
        {pins.map(s => <g key={s.id}><circle cx={s.map_x} cy={s.map_y} r={s.id === b.swim_id ? 3.5 : 2} fill={s.id === b.swim_id ? '#f2b632' : '#1f5135'} /><text x={s.map_x + 4} y={s.map_y + 1.5} fontSize="3.5">{s.name}{s.id === b.swim_id ? ' (yours)' : ''}</text></g>)}</svg>
      : <div className="muted" data-testid="arrival-no-map">This venue hasn't added a swim map.</div>}</div>
    <div className="card" data-testid="arrival-bring"><b>What to bring</b>{rules.length ? <><div className="muted">From the venue's rules:</div><ul>{rules.map(r => <li key={r}>{r}</li>)}</ul></> : <div className="muted">{MISSING}</div>}
      {Array.isArray(d.facilities) && d.facilities.length > 0 && <div>On site: {d.facilities.join(', ')}</div>}</div>
    <div className="card" data-testid="arrival-contact"><b>Contact</b><div><VenueContact v={v} /></div></div>
    <Link className="btn sec" href={`/venue/${v.slug}#rules`}>Full venue rules</Link> <Link className="btn sec" href={`/bookings/${b.id}`}>Back to booking</Link>
  </main></>;
}
