'use client';
import { useEffect, useState } from 'react'; import { useParams, useSearchParams } from 'next/navigation'; import { CONSENT_SAVE_FAILED } from '@shared/consent'; import Link from 'next/link'; import QRCode from 'qrcode'; import { sb, gbp, parseRange, fmt } from '@/lib/sb'; import { bookingIcs, icsFileName, stayInfo } from '@shared';
export default function Booking() {
  const { id } = useParams() as any; const newsFailed = useSearchParams().get('news') === 'failed'; const [b, setB] = useState<any>(null); const [qr, setQr] = useState(''); const [msg, setMsg] = useState(''); const [err, setErr] = useState('');
  const load = () => sb().from('bookings').select('*, swims(name), venues(name,slug,cancel_free_days,cancel_after,postcode,data,phone_display,lat,lng)').eq('id', id).single().then(r => { setB(r.data); if (r.data) QRCode.toDataURL(`EC-TEST|${r.data.ref}|${r.data.id}`, { margin: 1, width: 220 }).then(setQr); });
  useEffect(() => { load(); }, [id]);
  if (!b) return <main>Loading…</main>;
  const [a, d] = parseRange(b.nights); const party = (b.party || []) as any[];
  async function cancel() { if (!confirm('Cancel this booking?')) return; const { data, error } = await sb().rpc('cancel_booking', { p_booking_id: b.id }); if (error) setErr(error.message); else { setMsg(data); load(); } }
  return <><header className="h">Booking {b.ref}</header><main>
    {b.status === 'confirmed' && <div className="ok" data-testid="confirmed">Booked! Show this ticket to the bailiff.</div>}{newsFailed && <div className="err" role="alert" data-testid="news-failed">{CONSENT_SAVE_FAILED}<Link className="btn sec" data-testid="news-failed-account" href="/account" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, marginTop: 8 }}>Open Account</Link></div>}
    <div className="card" style={{ textAlign: 'center' }}>{qr && b.status === 'confirmed' && <img src={qr} alt="QR ticket" data-testid="qr" width={200} height={200} />}<div className="muted">Test QR ticket: {b.ref}</div></div>
    <div className="card"><b>{b.venues.name}</b><div>{b.is_exclusive ? 'Whole lake exclusive' : b.swims.name}</div><div>{fmt(a)} to {fmt(d)}</div>
      <div>Party: you{party.map(p => `, ${p.name} (${p.type})`).join('')}</div>
      <table><tbody><tr><td>Total</td><td>{gbp(b.total_pence)}</td></tr><tr><td>Paid now (test, no money moved)</td><td>{gbp(b.paid_now_pence)}</td></tr><tr><td>Booking fee</td><td>£0.00</td></tr></tbody></table>
      <div>Status: <b data-testid="status">{b.status}</b></div></div>
    {msg && <div className="ok" data-testid="cancel-msg">{msg}</div>}{err && <div className="err">{err}</div>}
    {b.status === 'confirmed' && <><div className="muted">Venue rule: free cancellation up to {b.venues.cancel_free_days} days before arrival.</div>
      <button className="btn sec" data-testid="add-calendar" aria-label="Add this trip to your calendar" onClick={() => { const st = stayInfo(b.venues); const ics = bookingIcs({ id: b.id, ref: b.ref, venue: b.venues.name, swim: b.is_exclusive ? 'Whole lake' : b.swims.name, arrive: a, depart: d, arriveFrom: st.arriveFrom, leaveBy: st.leaveBy, postcode: st.postcode, address: b.venues.data?.gate_address || b.venues.data?.address || null, lat: b.venues.lat, lng: b.venues.lng, phone: st.bailiffPhone || b.venues.phone_display, rules: st.rules }); const u = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); const el = document.createElement('a'); el.href = u; el.download = icsFileName(b.ref); document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); }}>📅 Add to calendar</button>
      <Link className="btn sec" data-testid="arrival-link" href={`/bookings/${b.id}/arrival`}>Arrival info</Link>
      <Link className="btn sec" data-testid="change" href={`/venue/${b.venues.slug}/book?change=${b.id}&arrive=${a}`}>Change dates</Link>
      <button className="btn warn" data-testid="cancel" onClick={cancel}>Cancel booking</button></>}
  </main></>;
}
