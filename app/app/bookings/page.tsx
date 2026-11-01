'use client';
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { sb, parseRange, fmt } from '@/lib/sb'; import { useUser } from '@/lib/useUser'; import { WAITLIST_HOW, offerLeftText, freedAgoText, queueText, waitMissText, venueClosedText } from '@shared';
export default function Bookings() {
  const u = useUser(); const [b, setB] = useState<any[] | null>(null); const [wl, setWl] = useState<any[]>([]); const [wErr, setWErr] = useState(''); const [, tick] = useState(0);
  const loadWl = async () => { const r = await sb().rpc('my_waitlist'); if (!r.error) setWl(r.data || []); };
  useEffect(() => { if (!u) return; loadWl(); const t = setInterval(() => { tick(x => x + 1); loadWl(); }, 30000); return () => clearInterval(t); }, [u]);
  async function claim(w: any) { setWErr(''); const { data, error } = await sb().rpc('claim_waitlist', { p_id: w.id }); if (error) { setWErr(error.message); return loadWl(); }
    if (data?.ok) { location.href = '/hold/' + data.hold_id; return; } setWErr(waitMissText(data?.reason)); loadWl(); }
  useEffect(() => { if (u) sb().from('bookings').select('*, swims(name), venues(name,slug)').eq('user_id', u.id).order('created_at', { ascending: false }).then(r => setB((r.data || []).filter((x: any, i: number, a: any[]) => !x.group_id || a.findIndex(y => y.group_id === x.group_id) === i))); }, [u]);
  if (u === null) return <><header className="h">My bookings</header><main><Link className="btn" href="/login?next=/bookings">Sign in</Link></main></>;
  return <><header className="h">My bookings</header><main>{wl.length > 0 && <div className="card" data-testid="waitlist"><b>🔔 Waitlist</b><div className="muted" data-testid="waitlist-how">{WAITLIST_HOW}</div>{wErr && <div className="err">{wErr}</div>}
      {wl.map(w => { const [a, d] = parseRange(w.nights); const offer = w.status === 'notified' && new Date(w.offer_expires_at).getTime() > Date.now(); return <div key={w.id} data-testid="waitlist-row" style={{ borderTop: '1px solid #eee', padding: '6px 0' }}>
        <b>{w.venue_name} · {w.swim_name} · {fmt(a)} to {fmt(d)}</b>
        {offer ? <><div data-testid="waitlist-offer"><b>It's free and it's your turn. {offerLeftText(w.offer_expires_at)}</b></div>{w.freed_at && <div className="muted">{freedAgoText(w.freed_at)}</div>}
          <button className="btn" data-testid="waitlist-claim" onClick={() => claim(w)}>Hold it now for 10 minutes</button></>
        : w.status === 'passed' ? <div className="muted" data-testid="waitlist-passed">Your 30 minutes ran out, so it went to the next angler. Join again from the venue page if you still want it.</div>
        : <>{w.cancel_reason === 'venue_closed' && <div className="muted" data-testid="waitlist-venue-closed">{venueClosedText(a, d)}</div>}<div className="muted" data-testid="waitlist-pos">{queueText(w.queue_pos)}</div></>}
        {w.status !== 'passed' && <button className="btn sec" data-testid="waitlist-leave" onClick={async () => { await sb().rpc('leave_waitlist', { p_id: w.id }); loadWl(); }}>Leave waitlist</button>}</div>; })}</div>}
    {b?.length === 0 && <div className="card">No bookings yet.</div>}
    {b?.map(x => { const [a, d] = parseRange(x.nights); return <Link key={x.id} href={'/bookings/' + x.id} style={{ textDecoration: 'none', color: 'inherit' }}><div className="card" data-testid="booking-card">
      <b>{x.venues.name}</b><div>{x.is_exclusive ? 'Whole lake exclusive' : x.swims.name} · {fmt(a)} to {fmt(d)}</div><span className={'st ' + (x.status === 'confirmed' ? 'free' : 'booked')}>{x.status}</span> <span className="muted">Ref {x.ref}</span></div></Link>; })}</main></>;
}
