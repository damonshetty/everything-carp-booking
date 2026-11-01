'use client';
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { sb, parseRange, fmt, addDays, overlaps, gbp } from '@/lib/sb'; import { useUser } from '@/lib/useUser'; import { useAvailability } from '@/lib/useAvailability';
const hhmm = (t: string) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });
export default function Dash() {
  const u = useUser(); const [v, setV] = useState<any>(null); const [swims, setSwims] = useState<any[]>([]); const [lakes, setLakes] = useState<any[]>([]); const [bk, setBk] = useState<any[]>([]); const [blocks, setBlocks] = useState<any[]>([]); const [offers, setOffers] = useState<any[]>([]); const [confirmOffer, setConfirmOffer] = useState(false);
  const [tgt, setTgt] = useState(''); const [from, setFrom] = useState(addDays(new Date().toISOString().slice(0, 10), 1)); const [to, setTo] = useState(addDays(new Date().toISOString().slice(0, 10), 2)); const [msg, setMsg] = useState('');
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7)); const [calSwim, setCalSwim] = useState('');
  async function load(vid: number) {
    setBk((await sb().from('bookings').select('*, swims(name)').eq('venue_id', vid).order('nights')).data || []);
    setBlocks((await sb().from('holds').select('*, swims(name)').eq('venue_id', vid).eq('kind', 'venue_block').eq('status', 'active')).data || []);
    setOffers((await sb().from('holds').select('id, swim_id, nights, expires_at, swims(name)').eq('venue_id', vid).eq('kind', 'waitlist_offer').eq('status', 'active')).data || []); }
  useEffect(() => { if (!u) return; (async () => { const s = (await sb().from('venue_staff').select('venue_id, venues(*)').eq('user_id', u.id)).data?.[0]; if (!s) return setV(false);
    const sw = (await sb().from('swims').select('*').eq('venue_id', s.venue_id).order('name')).data || []; setSwims(sw); setCalSwim(sw[0]?.id || ''); setTgt('swim:' + (sw[0]?.id || '')); setV(s.venues);
    setLakes((await sb().from('lakes').select('*').eq('venue_id', s.venue_id)).data || []); load(s.venue_id); })(); }, [u]);
  const { rows } = useAvailability(v?.id || undefined);
  useEffect(() => { if (v) load(v.id); }, [rows.length]);
  const targetIds = () => tgt === 'venue:all' ? swims.map(s => s.id) : tgt.startsWith('lake:') ? swims.filter(s => s.lake_id === tgt.slice(5)).map(s => s.id) : [tgt.slice(5)];
  const hitOffers = () => offers.filter(o => targetIds().includes(o.swim_id) && overlaps(o.nights, from, to));
  async function block(force = false) { setMsg(''); const ids = targetIds();
    if (!force && hitOffers().length) { setConfirmOffer(true); return; } setConfirmOffer(false);
    const { error } = await sb().from('holds').insert(ids.map(id => ({ swim_id: id, venue_id: v.id, nights: `[${from},${to})`, kind: 'venue_block' })));
    setMsg(error ? (error.code === '23P01' ? 'Can\'t block: those dates clash with a booking or hold.' : error.message) : 'Dates blocked.'); load(v.id); }
  async function unblock(id: string) { await sb().from('holds').update({ status: 'released' }).eq('id', id); load(v.id); }
  if (u === null) return <><header className="h">Venue dashboard</header><main><Link className="btn" href="/login?next=/dashboard">Staff sign in</Link></main></>;
  if (v === false) return <><header className="h">Venue dashboard</header><main><div className="card">This account isn't venue staff. Sign in as staff-test@example.com.</div></main></>;
  if (!v) return <main>Loading…</main>;
  const first = month + '-01'; const days = new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate(); const pad = (new Date(first + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const dayState = (d: string) => { const hit = rows.filter(a => a.swim_id === calSwim && overlaps(a.nights, d, addDays(d, 1))); return hit.find(a => a.state === 'booked') ? 'booked' : hit.find(a => a.state === 'blocked') ? 'blocked' : hit.length ? 'held' : ''; };
  const conf = bk.filter(b => b.status === 'confirmed');
  return <><header className="h">Venue dashboard: {v.name}</header><main>
    <Link className="btn sec" data-testid="import-link" href="/dashboard/import">Import existing bookings (CSV / Excel)</Link>
    <div className="card"><b>Bookings</b> <span className="muted">({conf.length} confirmed)</span><table data-testid="dash-bookings"><thead><tr><th>Ref</th><th>Swim</th><th>Dates</th><th>Party</th><th>Paid</th></tr></thead><tbody>
      {conf.map(b => { const [a, d] = parseRange(b.nights); return <tr key={b.id}><td>{b.ref}</td><td>{b.swims.name.replace(' (TEST)', '')}{b.entered_by_venue ? ` · ${b.customer_name} (${b.source})` : ''}</td><td>{fmt(a)}–{fmt(d)}</td><td>{b.party_size || 1 + (b.party || []).length}</td><td>{gbp(b.paid_now_pence)}</td></tr>; })}</tbody></table></div>
    <div className="card"><b>Calendar</b><div className="row"><select data-testid="cal-swim" value={calSwim} onChange={e => setCalSwim(e.target.value)}>{swims.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select><input type="month" data-testid="cal-month" value={month} onChange={e => setMonth(e.target.value)} /></div>
      <div className="cal" data-testid="calendar">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <div key={'h' + i} style={{ background: 'none', fontWeight: 700 }}>{x}</div>)}{Array.from({ length: pad }, (_, i) => <div key={'p' + i} style={{ background: 'none' }} />)}
        {Array.from({ length: days }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, '0')}`; return <div key={d} className={dayState(d)} data-testid={'day-' + d} data-state={dayState(d) || 'free'}>{i + 1}</div>; })}</div>
      <div className="muted">Green free · amber held · red booked · grey blocked (live)</div></div>
    <div className="card"><b>Block dates</b><select data-testid="block-target" value={tgt} onChange={e => setTgt(e.target.value)}>{swims.map(s => <option key={s.id} value={'swim:' + s.id}>{s.name}</option>)}{lakes.map(l => <option key={l.id} value={'lake:' + l.id}>Whole lake: {l.name}</option>)}<option value="venue:all">Whole venue (every swim)</option></select>
      <div className="row"><label>From<input type="date" data-testid="block-from" value={from} onChange={e => setFrom(e.target.value)} /></label><label>Until (not incl.)<input type="date" data-testid="block-to" value={to} onChange={e => setTo(e.target.value)} /></label></div>
      <button className="btn" data-testid="block" disabled={!tgt.slice(5)} onClick={() => block()}>Block dates</button>
      {confirmOffer && <div className="card" data-testid="block-confirm" role="alertdialog"><b>This cancels a live waitlist offer.</b> <span className="muted">{hitOffers().map(o => `${o.swims.name.replace(' (TEST)', '')} is offered to a waitlist angler until ${hhmm(o.expires_at)}`).join('; ')}. They keep their place in the queue and get first refusal when you unblock.</span>
        <div className="row"><button className="btn" data-testid="block-confirm-yes" onClick={() => block(true)}>Block anyway</button><button className="btn sec" data-testid="block-confirm-no" onClick={() => setConfirmOffer(false)}>Keep the offer</button></div></div>}{msg && <div className="muted" data-testid="block-msg">{msg}</div>}
      {offers.map(o => { const [a, d] = parseRange(o.nights); return <div key={o.id} className="muted" data-testid="offer-row">{o.swims.name}: {fmt(a)}–{fmt(d)} · Offered to a waitlist angler until {hhmm(o.expires_at)}</div>; })}
      {blocks.map(b => { const [a, d] = parseRange(b.nights); return <div key={b.id} className="row" style={{ alignItems: 'center' }}><span>{b.swims.name}: {fmt(a)}–{fmt(d)}</span><button className="tag" style={{ border: 0, flex: 0 }} onClick={() => unblock(b.id)}>Unblock</button></div>; })}</div>
  </main></>;
}
