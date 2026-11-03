'use client';
import { PublicNumberToggle } from '@/lib/PublicNumberToggle'; import { FeedbackCard } from '@/lib/FeedbackCard';
import { VENUE_COLS } from '@shared';
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { sb, parseRange, fmt, addDays, overlaps, gbp } from '@/lib/sb'; import { useUser } from '@/lib/useUser'; import { useAvailability } from '@/lib/useAvailability';
const initials = (n?: string | null) => (n || '').split(/\s+/).filter(Boolean).map(w => w[0].toUpperCase() + '.').join('');
const todayLondon = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' });
const hhmm = (t: string) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' });
export default function Dash() {
  const u = useUser(); const [v, setV] = useState<any>(null); const [swims, setSwims] = useState<any[]>([]); const [lakes, setLakes] = useState<any[]>([]); const [bk, setBk] = useState<any[]>([]); const [blocks, setBlocks] = useState<any[]>([]); const [offers, setOffers] = useState<any[]>([]); const [confirmOffer, setConfirmOffer] = useState(false);
  const [tgt, setTgt] = useState(''); const [from, setFrom] = useState(addDays(new Date().toISOString().slice(0, 10), 1)); const [to, setTo] = useState(addDays(new Date().toISOString().slice(0, 10), 2)); const [msg, setMsg] = useState(''); const [dy, setDy] = useState({ swim: '', from: '', to: '', name: '', source: 'phone', paid: '' }); const [dmsg, setDmsg] = useState('');
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7)); const [calSwim, setCalSwim] = useState('');
  async function load(vid: number) {
    setBk((await sb().from('bookings').select('*, swims(name)').eq('venue_id', vid).order('nights')).data || []);
    setBlocks((await sb().from('holds').select('*, swims(name)').eq('venue_id', vid).eq('kind', 'venue_block').eq('status', 'active')).data || []);
    setOffers((await sb().from('holds').select('id, swim_id, nights, expires_at, swims(name)').eq('venue_id', vid).eq('kind', 'waitlist_offer').eq('status', 'active')).data || []); }
  useEffect(() => { if (!u) return; (async () => { const s = (await sb().from('venue_staff').select(`venue_id, venues(${VENUE_COLS})`).eq('user_id', u.id)).data?.[0]; if (!s) return setV(false);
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
  // clash message names the booking it hits (ref + initials only), or says it is a hold/block
  const clashWith = (sw: string, a: string, d: string) => { const b = bk.find(x => x.status === 'confirmed' && x.swim_id === sw && overlaps(x.nights, a, d));
    if (b) { const [x, y] = parseRange(b.nights); return `${b.ref}${b.customer_name ? ' (' + initials(b.customer_name) + ')' : ' (online booking)'}, ${fmt(x)}–${fmt(y)}`; }
    const r = rows.find(x => x.swim_id === sw && overlaps(x.nights, a, d)); return r ? (r.state === 'blocked' ? 'a blocked date' : 'a hold that is being paid for now') : ''; };
  const dSwim = () => dy.swim || swims[0]?.id || '';
  const stateOn = (sw: string, d: string) => { const hit = rows.filter(a => a.swim_id === sw && overlaps(a.nights, d, addDays(d, 1))); return hit.find(a => a.state === 'booked') ? 'booked' : hit.find(a => a.state === 'blocked') ? 'blocked' : hit.length ? 'held' : ''; };
  const pickDay = (d: string) => { if (dy.from && dy.to === addDays(dy.from, 1) && d >= dy.to) setDy({ ...dy, to: addDays(d, 1) }); else setDy({ ...dy, from: d, to: addDays(d, 1) }); };
  const quick = (k: 'tonight' | 'weekend') => { const t = todayLondon(); const dow = new Date(t + 'T12:00:00Z').getUTCDay();
    if (k === 'tonight') return setDy({ ...dy, from: t, to: addDays(t, 1) });
    const f = dow === 6 ? t : dow === 0 ? addDays(t, 5) : addDays(t, 5 - dow); setDy({ ...dy, from: f, to: dow === 6 ? addDays(t, 1) : addDays(f, 2) }); };
  async function diary() { setDmsg(''); const { data, error } = await sb().rpc('diary_add_booking', { p_swim: dy.swim || swims[0]?.id, p_arrive: dy.from, p_depart: dy.to, p_name: dy.name, p_source: dy.source, p_paid_pence: Math.round((+dy.paid || 0) * 100) });
    setDmsg(error ? error.message : data.ok ? `Added ${data.ref}.` : data.reason === 'overlap' ? (c => c ? `Can't add: that clashes with ${c}.` : 'Can\'t add: that swim is already booked, held or blocked on those dates.')(clashWith(dSwim(), dy.from, dy.to)) : data.reason === 'dates' ? 'Check the dates (arrive today or later, leave after arriving).' : 'Add a name.'); if (data?.ok) { setDy({ ...dy, name: '', paid: '' }); load(v.id); } }
  async function unblock(id: string) { await sb().from('holds').update({ status: 'released' }).eq('id', id); load(v.id); }
  if (u === null) return <><header className="h">Venue dashboard</header><main><Link className="btn" href="/login?next=/dashboard">Staff sign in</Link></main></>;
  if (v === false) return <><header className="h">Venue dashboard</header><main><div className="card">This account isn't venue staff. Sign in as staff-test@example.com.</div></main></>;
  if (!v) return <main>Loading…</main>;
  const first = month + '-01'; const days = new Date(+month.slice(0, 4), +month.slice(5, 7), 0).getDate(); const pad = (new Date(first + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const dayState = (d: string) => { const hit = rows.filter(a => a.swim_id === calSwim && overlaps(a.nights, d, addDays(d, 1))); return hit.find(a => a.state === 'booked') ? 'booked' : hit.find(a => a.state === 'blocked') ? 'blocked' : hit.length ? 'held' : ''; };
  const conf = bk.filter(b => b.status === 'confirmed');
  return <><header className="h">{(v.name || '').replace(/\s*\(TEST[^)]*\)/, '')}</header><main>
    {!v.onboarding?.finished_at && v.is_test && v.claimed_by && <Link className="btn" data-testid="continue-setup" href="/onboarding">Continue setup</Link>}
    {v.diary_mode && <div className="tag on" data-testid="diary-mode">Free diary mode: no online payments</div>}
    {v && <PublicNumberToggle venueId={v.id} />}
    <div className="card" data-testid="diary-card"><b>Add a phone or cash booking</b><div className="muted">For the diary. Uses the same rule as online bookings: no two bookings, holds or blocks on one swim at once.</div>
      <select data-testid="diary-swim" aria-label="Swim" value={dy.swim || swims[0]?.id || ''} onChange={e => setDy({ ...dy, swim: e.target.value })}>{swims.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <div className="row"><button className="tag" style={{ border: 0, minHeight: 44 }} data-testid="diary-tonight" onClick={() => quick('tonight')}>Tonight</button><button className="tag" style={{ border: 0, minHeight: 44 }} data-testid="diary-weekend" onClick={() => quick('weekend')}>This weekend</button></div>
      <div className="muted">Or tap a day to arrive, then tap a later day to stay longer.</div>
      <div className="cal" data-testid="diary-cal">{(() => { const t = todayLondon(); const pad0 = (new Date(t + 'T12:00:00Z').getUTCDay() + 6) % 7; return <>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <div key={'h' + i} style={{ background: 'none', fontWeight: 700 }}>{x}</div>)}{Array.from({ length: pad0 }, (_, i) => <div key={'p' + i} style={{ background: 'none' }} />)}
        {Array.from({ length: 28 }, (_, i) => { const d = addDays(t, i); const st = stateOn(dSwim(), d); const sel = dy.from && d >= dy.from && d < dy.to;
          return <button key={d} data-testid={'dday-' + d} data-state={st || 'free'} aria-pressed={!!sel} aria-label={`${fmt(d)}${st ? ', ' + st : ', free'}`} className={st} onClick={() => pickDay(d)} style={{ border: sel ? '3px solid #0d0d0d' : 0, minHeight: 44, font: 'inherit' }}>{+d.slice(8)}</button>; })}</>; })()}</div>
      <div className="row dates"><label>Arrive<input type="date" data-testid="diary-from" value={dy.from} onChange={e => setDy({ ...dy, from: e.target.value })} /></label><label>Leave<input type="date" data-testid="diary-to" value={dy.to} onChange={e => setDy({ ...dy, to: e.target.value })} /></label></div>
      {dy.from && dy.to && <div className="muted">{fmt(dy.from)} to {fmt(dy.to)}</div>}
      <label>Lead angler (adult) name<input data-testid="diary-name" value={dy.name} onChange={e => setDy({ ...dy, name: e.target.value })} /></label>
      <div className="row"><label>How booked<select data-testid="diary-source" value={dy.source} onChange={e => setDy({ ...dy, source: e.target.value })}><option value="phone">Phone</option><option value="cash">Cash</option><option value="email">Email</option><option value="walk_in">Walk-in</option></select></label><label>Paid £<input inputMode="decimal" data-testid="diary-paid" value={dy.paid} onChange={e => setDy({ ...dy, paid: e.target.value })} /></label></div>
      <button className="btn" data-testid="diary-add" disabled={!dy.from || !dy.to} onClick={diary}>Add to diary</button>{dmsg && <div className="muted" role="status" data-testid="diary-msg">{dmsg}</div>}</div>
    <Link className="btn sec" data-testid="import-link" href="/dashboard/import">Import existing bookings (CSV / Excel)</Link>
    <div className="card"><b>Bookings</b> <span className="muted">({conf.length} confirmed)</span><table data-testid="dash-bookings"><thead><tr><th>Ref</th><th>Swim</th><th>Dates</th><th>Party</th><th>Paid</th></tr></thead><tbody>
      {conf.map(b => { const [a, d] = parseRange(b.nights); return <tr key={b.id}><td>{b.ref}</td><td>{b.swims.name.replace(' (TEST)', '')}{b.entered_by_venue ? ` · ${b.customer_name} (${b.source})` : ''}</td><td>{fmt(a)}–{fmt(d)}</td><td>{b.party_size || 1 + (b.party || []).length}</td><td>{gbp(b.paid_now_pence)}</td></tr>; })}</tbody></table></div>
    <div className="card"><b>Calendar</b><div className="row"><select data-testid="cal-swim" value={calSwim} onChange={e => setCalSwim(e.target.value)}>{swims.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select><input type="month" data-testid="cal-month" value={month} onChange={e => setMonth(e.target.value)} /></div>
      <div className="cal" data-testid="calendar">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <div key={'h' + i} style={{ background: 'none', fontWeight: 700 }}>{x}</div>)}{Array.from({ length: pad }, (_, i) => <div key={'p' + i} style={{ background: 'none' }} />)}
        {Array.from({ length: days }, (_, i) => { const d = `${month}-${String(i + 1).padStart(2, '0')}`; return <div key={d} className={dayState(d)} data-testid={'day-' + d} data-state={dayState(d) || 'free'}>{i + 1}</div>; })}</div>
      <div className="muted">Green free · amber held · red booked · grey blocked (live)</div></div>
    <div className="card"><b>Block dates</b><select data-testid="block-target" value={tgt} onChange={e => setTgt(e.target.value)}>{swims.map(s => <option key={s.id} value={'swim:' + s.id}>{s.name}</option>)}{lakes.map(l => <option key={l.id} value={'lake:' + l.id}>Whole lake: {l.name}</option>)}<option value="venue:all">Whole venue (every swim)</option></select>
      <div className="row dates"><label>From<input type="date" data-testid="block-from" value={from} onChange={e => setFrom(e.target.value)} /></label><label>Until (not incl.)<input type="date" data-testid="block-to" value={to} onChange={e => setTo(e.target.value)} /></label></div>
      <div className="muted" data-testid="block-dates-text">{from && to ? `${fmt(from)} to ${fmt(to)}` : ''}</div><button className="btn" data-testid="block" disabled={!tgt.slice(5)} onClick={() => block()}>Block dates</button>
      {confirmOffer && <div className="card" data-testid="block-confirm" role="alertdialog"><b>This cancels a live waitlist offer.</b> <span className="muted">{hitOffers().map(o => `${o.swims.name.replace(' (TEST)', '')} (${fmt(parseRange(o.nights)[0])}–${fmt(parseRange(o.nights)[1])}) is offered to a waitlist angler until ${hhmm(o.expires_at)}`).join('; ')}. They keep their place in the queue and get first refusal when you unblock.</span>
        <div className="row"><button className="btn" data-testid="block-confirm-yes" onClick={() => block(true)}>Block anyway</button><button className="btn sec" data-testid="block-confirm-no" onClick={() => setConfirmOffer(false)}>Keep the offer</button></div></div>}{msg && <div className="muted" data-testid="block-msg">{msg}</div>}
      {offers.map(o => { const [a, d] = parseRange(o.nights); return <div key={o.id} className="muted" data-testid="offer-row">{o.swims.name}: {fmt(a)}–{fmt(d)} · Offered to a waitlist angler until {hhmm(o.expires_at)}</div>; })}
      {blocks.map(b => { const [a, d] = parseRange(b.nights); return <div key={b.id} className="row" style={{ alignItems: 'center' }}><span>{b.swims.name}: {fmt(a)}–{fmt(d)}</span><button className="tag" style={{ border: 0, flex: 0 }} onClick={() => unblock(b.id)}>Unblock</button></div>; })}</div>
    {v.is_test && <FeedbackCard venueId={v.id} />}
  </main></>;
}
