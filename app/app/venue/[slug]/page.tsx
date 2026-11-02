'use client';
import { VENUE_COLS } from '@shared';
import { VenueContact } from '@/lib/Contact';
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { useParams } from 'next/navigation'; import { sb, gbp } from '@/lib/sb';
const K: Record<string, string> = { night: 'Per night (per angler)', day: 'Day ticket', junior: 'Junior per night', guest: 'Non-fishing guest per night' };
export default function Venue() {
  const { slug } = useParams() as any; const [v, setV] = useState<any>(null); const [p, setP] = useState<any[]>([]);
  useEffect(() => { sb().from('venues').select(VENUE_COLS).eq('slug', slug).single().then(r => { setV(r.data); if (r.data) sb().from('prices').select('*').eq('venue_id', r.data.id).then(x => setP(x.data || [])); }); }, [slug]);
  if (!v) return <main>Loading…</main>;
  if (!v.is_test) { const d = v.data || {}, pr = d.prices_gbp || {}, online = d.booking_url || d.permit_online_url;
    const rows = Object.entries(pr).filter(([, x]) => typeof x === 'number' && (x as number) > 0) as [string, number][];
    return <><header className="h">{v.name}</header><main>
      <div className="card"><b>{v.name}</b><div className="muted">{[v.town, v.county, v.postcode].filter(Boolean).join(', ')}</div>
        {d.status_badge?.label && <span className="tag on" data-testid="badge">{d.status_badge.label}</span>}{d.venue_type_label && <span className="tag">{d.venue_type_label}</span>}<span className="tag">Night fishing: {d.night_fishing_filter || 'unknown'}</span></div>
      {online ? <a className="btn" data-testid="official-book" href={online} target="_blank" rel="noopener">Book on the official site</a>
        : <div className="card" data-testid="call-to-book"><b>Call to book</b><div className="muted">Online booking isn't available. Contact details are on the official listing.</div></div>}
      {d.url && <a className="btn sec" data-testid="listing" href={d.url} target="_blank" rel="noopener">Open full listing</a>}
      <div className="card"><b>Prices</b><table><tbody>{rows.map(([k, x]) => <tr key={k}><td>{k.replace(/_/g, ' ')}</td><td>£{x}</td></tr>)}{!rows.length && <tr><td data-testid="no-price">Prices not published</td></tr>}</tbody></table>{d.price_notes && <div className="muted">{d.price_notes}</div>}</div>
      {d.about && <div className="card"><b>About</b><div>{d.about}</div></div>}
      <div className="muted">Listing facts from Everything Carp. Not bookable in this TEST app.</div></main></>; }
  return <><header className="h">{v.name}</header><main>
    <div className="card"><b>Prices</b><table><tbody>{p.map(x => <tr key={x.id}><td>{K[x.kind]}</td><td>{gbp(x.amount_pence)}</td></tr>)}{!p.length && <tr><td>Price not published</td></tr>}</tbody></table>
      <div className="muted">Booking fee £0. Free cancellation up to {v.cancel_free_days} days before arrival, then {v.cancel_after === 'deposit_kept' ? 'deposit kept' : v.cancel_after.replace('_', ' ')}.</div></div>
    <div className="card" id="rules"><b>Rules</b><div className="muted">{v.data?.rules || 'Not published'}</div></div>
    <div className="card"><b>Facilities</b><br />{(v.data?.facilities || []).map((f: string) => <span key={f} className="tag">{f}</span>)}</div>
    {v.bookable ? <Link className="btn" data-testid="book-now" href={`/venue/${slug}/book`}>Book now (no booking fee)</Link>
      : <div className="card" data-testid="call-to-book"><b>Book by phone or email</b><div><VenueContact v={v} prefix="Call to book:" testId="call-to-book-phone" /></div></div>}
  </main></>;
}
