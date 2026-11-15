'use client';
import { VENUE_COLS, bookStateFromParams } from '@shared';
import { useEffect, useMemo, useRef, useState, Suspense } from 'react'; import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { sb, overlaps, addDays, fmt } from '@/lib/sb'; import { useUser } from '@/lib/useUser'; import { useAvailability } from '@/lib/useAvailability';
const tomorrow = () => addDays(new Date().toISOString().slice(0, 10), 1);
function Book() {
  const { slug } = useParams() as any; const sp = useSearchParams(); const r = useRouter(); const user = useUser();
  const [v, setV] = useState<any>(null); const [lakes, setLakes] = useState<any[]>([]); const [swims, setSwims] = useState<any[]>([]);
  const [arrive, setArrive] = useState(sp.get('arrive') || tomorrow()); const [nights, setNights] = useState(+(sp.get('nights') || 2));
  const [sel, setSel] = useState<string | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [wmsg, setWmsg] = useState('');
  const depart = addDays(arrive, nights);
  useEffect(() => { sb().from('venues').select(VENUE_COLS).eq('slug', slug).single().then(async ({ data }) => { setV(data); if (!data) return;
    setLakes((await sb().from('lakes').select('*').eq('venue_id', data.id).order('name')).data || []); setSwims((await sb().from('swims').select('*').eq('venue_id', data.id).order('name')).data || []); }); }, [slug]);
  useEffect(() => {
    const apply = () => { const s = bookStateFromParams(window.location.hash, window.location.search, tomorrow(), 2); setArrive(s.arrive); setNights(s.nights); const c = s.change || sp.get('change'); if (c) sessionStorage.setItem('changeFrom', c); };
    apply(); window.addEventListener('hashchange', apply); return () => window.removeEventListener('hashchange', apply);
  }, [sp]);
  const statusRef = useRef<HTMLDivElement>(null); const { rows, live, loaded, error: loadErr, retry } = useAvailability(v?.id);
  useEffect(() => { setSel(null); }, [arrive, nights]); // N1: a picked swim is cleared when the dates change (as on Expo)
  const state = useMemo(() => { const m: Record<string, string> = {}; if (!loaded) { for (const s of swims) m[s.id] = 'checking'; return m; } for (const s of swims) { const hit = rows.filter(a => a.swim_id === s.id && overlaps(a.nights, arrive, depart) && !(a.state === 'held' && a.expires_at && Date.parse(a.expires_at) < Date.now()));
    m[s.id] = !s.is_open ? 'closed' : hit.find(a => a.state === 'booked') ? 'booked' : hit.find(a => a.state === 'blocked') ? 'blocked' : hit.length ? 'held' : 'free'; } return m; }, [rows, swims, arrive, depart, loaded]);
  async function hold(lakeId?: string) {
    setErr(''); if (!user) return r.push('/login?next=' + encodeURIComponent(location.pathname + location.search));
    setBusy(true);
    const res = lakeId ? await sb().rpc('create_lake_hold', { p_lake_id: lakeId, p_arrive: arrive, p_depart: depart }) : await sb().rpc('create_hold', { p_swim_id: sel, p_arrive: arrive, p_depart: depart });
    setBusy(false);
    if (res.error) return setErr(res.error.message);
    const h = Array.isArray(res.data) ? res.data[0] : res.data; r.push('/hold/' + h.id);
  }
  if (!v) return <main>Loading…</main>;
  return <><header className="h">Book: {v.name}</header><main>
    <div className="card"><div className="row"><label>Arrive<input type="date" data-testid="arrive" value={arrive} min={tomorrow()} onChange={e => setArrive(e.target.value)} /></label>
      <label>Nights<select data-testid="nights" value={nights} onChange={e => setNights(+e.target.value)}>{[1, 2, 3, 4, 7].map(n => <option key={n}>{n}</option>)}</select></label></div>
      <div className="muted">{fmt(arrive)} to {fmt(depart)} · <span data-testid="live">{live && loaded ? '● Live availability' : '○ checking availability…'}</span></div></div>
    {/* S1: polite screen-reader announcements; S2: failed or >10 s first read shows an error with a 44px Retry */}
    <div ref={statusRef} tabIndex={-1} role="status" aria-live="polite" data-testid="availability-status" className="sr-only">{loaded ? 'Swims loaded' : loadErr ? '' : 'Checking which swims are free…'}</div>
    {loadErr && !loaded && <div className="err" role="alert" data-testid="availability-error"><b>Couldn't check which swims are free</b><div>Check your connection, then try again.</div>
      <button className="btn" data-testid="availability-retry" style={{ minHeight: 44, minWidth: 44 }} onClick={() => { retry(); setTimeout(() => statusRef.current?.focus(), 0); }}>Retry</button></div>}
    {lakes.map(l => { const ls = swims.filter(s => s.lake_id === l.id); const allFree = ls.every(s => state[s.id] === 'free'); return <div className="card" key={l.id}><b>{l.name}</b>
      <svg viewBox="0 0 100 60" style={{ width: '100%', background: '#cfe3d4', borderRadius: 10, margin: '8px 0' }} data-testid="swim-map" role="group" aria-label="Swim map, drawn not to scale. You can also pick from the list below.">
        <ellipse cx="50" cy="30" rx="40" ry="20" fill="#8fc1d8" />
        {ls.filter(s => s.map_x != null).map(s => <g key={s.id} role="button" tabIndex={0} data-testid={'peg-' + s.id} aria-label={`${s.name.replace(' (TEST)', '')}, ${({ free: 'available', held: 'held', booked: 'booked', checking: 'checking availability' } as any)[state[s.id]] || 'closed'}`} onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && state[s.id] === 'free' && setSel(s.id)} onClick={() => state[s.id] === 'free' && setSel(s.id)} style={{ cursor: 'pointer' }}>
          <circle cx={s.map_x} cy={s.map_y * 0.6} r="4" fill={state[s.id] === 'free' ? (sel === s.id ? '#1f5135' : '#2e8b57') : state[s.id] === 'held' ? '#e0a100' : '#b03a2e'} stroke="#fff" strokeWidth=".8" />
          <text x={s.map_x} y={s.map_y * 0.6 + 8} fontSize="3.4" textAnchor="middle">{s.name.replace(' (TEST)', '')}</text></g>)}</svg>
      <div className="key" data-testid="map-key"><span className="st free">✓ Available</span><span className="st held">⏳ Held</span><span className="st booked">✕ Booked</span><span className="st blocked">⛔ Closed</span></div><div className="muted">Basic swim map (drawn, not to scale). Tap an available swim.</div>
      {ls.map(s => <button key={s.id} data-testid={'swim-' + s.name.replace(/\W+/g, '-')} className={'swim' + (sel === s.id ? ' sel' : '')} disabled={state[s.id] !== 'free'} onClick={() => setSel(s.id)}>
        <span style={{ textAlign: 'left' }}>{s.name}<br /><span className="muted">{s.notes || `Up to ${s.capacity} angler${s.capacity > 1 ? 's' : ''}`}</span></span>
        <span className={'st ' + state[s.id]} data-testid={'state-' + s.name.replace(/\W+/g, '-')}>{({ free: '✓ Available', held: '⏳ Held', booked: '✕ Booked', blocked: '⛔ Closed', closed: '⛔ Closed', checking: 'Checking…' } as any)[state[s.id]]}</span></button>)}
      {ls.filter(s => state[s.id] === 'held' || state[s.id] === 'booked').map(s => <button key={'w' + s.id} className="btn sec" data-testid={'waitlist-join-' + s.name.replace(/\W+/g, '-')} onClick={async () => {
        if (!user) { location.href = '/login?next=' + encodeURIComponent(location.pathname + location.search); return; }
        const { error } = await sb().rpc('join_waitlist', { p_swim_id: s.id, p_arrive: arrive, p_depart: depart }); setWmsg(error ? error.message : `You're on the waitlist for ${s.name.replace(' (TEST)', '')}. See My bookings.`); }}>Join the waitlist for {s.name.replace(' (TEST)', '')}</button>)}
      {wmsg && <div className="muted" role="status" data-testid="waitlist-msg">{wmsg}</div>}
      {l.exclusive_allowed && <button className="btn sec" data-testid="exclusive" disabled={!allFree || busy} onClick={() => hold(l.id)}>Book whole lake exclusive ({ls.length} swims)</button>}</div>; })}
    {err && <div className="err" data-testid="hold-error">{err}</div>}
    <button className="btn" data-testid="hold" disabled={!sel || busy || state[sel!] !== 'free'} onClick={() => hold()}>{user === null ? 'Sign in to hold this swim' : 'Hold swim for 10 minutes'}</button>
  </main></>;
}
export default function P() { return <Suspense><Book /></Suspense>; }
