'use client';
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { sb, parseRange, fmt } from '@/lib/sb'; import { useUser } from '@/lib/useUser';
export default function Bookings() {
  const u = useUser(); const [b, setB] = useState<any[] | null>(null);
  useEffect(() => { if (u) sb().from('bookings').select('*, swims(name), venues(name,slug)').eq('user_id', u.id).order('created_at', { ascending: false }).then(r => setB((r.data || []).filter((x: any, i: number, a: any[]) => !x.group_id || a.findIndex(y => y.group_id === x.group_id) === i))); }, [u]);
  if (u === null) return <><header className="h">My bookings</header><main><Link className="btn" href="/login?next=/bookings">Sign in</Link></main></>;
  return <><header className="h">My bookings</header><main>{b?.length === 0 && <div className="card">No bookings yet.</div>}
    {b?.map(x => { const [a, d] = parseRange(x.nights); return <Link key={x.id} href={'/bookings/' + x.id} style={{ textDecoration: 'none', color: 'inherit' }}><div className="card" data-testid="booking-card">
      <b>{x.venues.name}</b><div>{x.is_exclusive ? 'Whole lake exclusive' : x.swims.name} · {fmt(a)} to {fmt(d)}</div><span className={'st ' + (x.status === 'confirmed' ? 'free' : 'booked')}>{x.status}</span> <span className="muted">Ref {x.ref}</span></div></Link>; })}</main></>;
}
