'use client';
import { useEffect, useMemo, useState } from 'react'; import Link from 'next/link'; import { cluster } from '@shared'; import { sb } from '@/lib/sb';
type P = { id: number; slug: string; name: string; lat: number; lng: number; is_test: boolean; commercial_first_rank: number | null; town: string | null };
type B = { n: number; s: number; w: number; e: number }; const UK: B = { n: 59.5, s: 49.8, w: -8.3, e: 2 };
export default function MapPage() {
  const [pins, setPins] = useState<P[]>([]); const [b, setB] = useState<B>(UK); const [sel, setSel] = useState<P[] | null>(null);
  useEffect(() => { const q = (a: number) => sb().from('venues').select('id,slug,name,lat,lng,is_test,commercial_first_rank,town').not('lat', 'is', null).order('id').range(a, a + 999);
    Promise.all([q(0), q(1000), q(2000)]).then(rs => setPins(rs.flatMap(r => r.data || []) as P[])); }, []);
  const inBox = pins.filter(p => p.lat <= b.n && p.lat >= b.s && p.lng >= b.w && p.lng <= b.e); const groups = useMemo(() => cluster(inBox, (b.e - b.w) / 9), [inBox.length, b]);
  const W = 100, H = 130, X = (x: number) => ((x - b.w) / (b.e - b.w)) * W, Y = (y: number) => ((b.n - y) / (b.n - b.s)) * H;
  const zoom = (lat: number, lng: number) => { const dy = (b.n - b.s) / 3.2, dx = (b.e - b.w) / 3.2; setB({ n: lat + dy / 2, s: lat - dy / 2, w: lng - dx / 2, e: lng + dx / 2 }); };
  return <><header className="h">Map</header><main><div className="card" data-testid="map"><div className="muted">{pins.length.toLocaleString('en-GB')} venues · {inBox.length} in view. Click a cluster to zoom, a pin to open.</div>
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', maxHeight: 640 }}><rect width={W} height={H} rx="4" fill="#cfe3ea" />
      {groups.map(g => { const one = g.count === 1, p = g.items[0]; return <g key={g.lat + ':' + g.lng} style={{ cursor: 'pointer' }} data-testid={one ? 'pin-' + p.slug : 'cluster'} onClick={() => one ? (location.href = '/venue/' + p.slug) : (setSel(g.items), zoom(g.lat, g.lng))}>
        <circle cx={X(g.lng)} cy={Y(g.lat)} r={one ? 1.8 : Math.min(7, 2.6 + Math.sqrt(g.count) * 0.7)} fill={one ? (p.is_test ? '#1e6b42' : p.commercial_first_rank === 0 ? '#2f5d8a' : '#7a5300') : '#1f4d2b'} fillOpacity={one ? 1 : 0.85} stroke="#fff" strokeWidth=".5"><title>{one ? p.name : `${g.count} venues`}</title></circle>
        {!one && <text x={X(g.lng)} y={Y(g.lat) + 1.3} fontSize="3.4" fontWeight="bold" fill="#fff" textAnchor="middle">{g.count}</text>}</g>; })}</svg>
    <span className="tag on">■ TEST bookable</span><span className="tag">■ Commercial (blue)</span><span className="tag">■ Club / other (amber)</span>
    {b !== UK && <button className="btn sec" data-testid="map-reset" onClick={() => { setB(UK); setSel(null); }}>Show all of the UK</button>}</div>
    {(sel || []).slice(0, 30).map(p => <Link key={p.slug} href={'/venue/' + p.slug} style={{ textDecoration: 'none', color: 'inherit' }}><div className="card"><b>{p.name}</b><div className="muted">{p.town}</div></div></Link>)}</main></>;
}
