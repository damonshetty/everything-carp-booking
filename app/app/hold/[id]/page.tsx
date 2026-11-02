'use client';
import { VENUE_COLS } from '@shared';
import { useEffect, useState } from 'react'; import { useParams, useRouter } from 'next/navigation'; import { sb, gbp, parseRange, nightsBetween, fmt } from '@/lib/sb'; import { MARKETING_LABEL, MARKETING_SUBLINE, MARKETING_DEFAULT, consentArgs } from '@shared/consent';
export default function Hold() {
  const { id } = useParams() as any; const r = useRouter(); const [h, setH] = useState<any>(null); const [group, setGroup] = useState<any[]>([]); const [v, setV] = useState<any>(null); const [p, setP] = useState<any[]>([]);
  const [party, setParty] = useState<{ name: string; type: string }[]>([]); const [nm, setNm] = useState(''); const [ty, setTy] = useState('guest'); const [now, setNow] = useState(Date.now()); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [mk, setMk] = useState(MARKETING_DEFAULT);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { (async () => { const { data } = await sb().from('holds').select('*, swims(name)').eq('id', id).single(); if (!data) return setErr('Hold not found (signed in as the right user?)'); setH(data);
    if (data.group_id) setGroup((await sb().from('holds').select('*, swims(name)').eq('group_id', data.group_id)).data || []);
    setV((await sb().from('venues').select(VENUE_COLS).eq('id', data.venue_id).single()).data); setP((await sb().from('prices').select('*').eq('venue_id', data.venue_id).is('swim_id', null)).data || []); })(); }, [id]);
  if (!h || !v) return <main>{err || 'Loading…'}</main>;
  const [a, d] = parseRange(h.nights); const n = nightsBetween(a, d); const pr = (k: string) => p.find(x => x.kind === k)?.amount_pence || 0;
  const anglers = 1 + party.filter(x => x.type === 'angler').length, juniors = party.filter(x => x.type === 'junior').length, guests = party.filter(x => x.type === 'guest').length;
  const swimsN = group.length || 1; const total = n * (pr('night') * (group.length ? swimsN + anglers - 1 : anglers) + pr('junior') * juniors + pr('guest') * guests);
  const dep = Math.ceil(total * (v.deposit_percent ?? 100) / 100); const left = Math.max(0, Math.floor((Date.parse(h.expires_at) - now) / 1000)); const expired = h.status !== 'active' || left === 0;
  async function confirm() { setBusy(true); setErr(''); const { data, error } = await sb().rpc('test_confirm_booking', { p_hold_id: h.id, p_party: party }); if (error) { setBusy(false); return setErr(error.message); }
    let newsFailed = false; const ca = consentArgs(mk, 'web'); if (ca) { const c = await sb().rpc('set_marketing_consent', ca); newsFailed = !!c.error; }
    const ch = sessionStorage.getItem('changeFrom'); if (ch) { sessionStorage.removeItem('changeFrom'); await sb().rpc('cancel_booking', { p_booking_id: ch }); } r.push('/bookings/' + data.id + (newsFailed ? '?news=failed' : '')); }
  return <><header className="h">Your hold</header><main>
    <div className="card" style={{ textAlign: 'center' }}><div className="muted">Swim held for you for</div><div className="count" data-testid="countdown">{expired ? 'Expired' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</div></div>
    <div className="card"><b>{v.name}</b><div>{group.length ? `Whole lake exclusive: ${group.map(g => g.swims.name).join(', ')}` : h.swims.name}</div><div>{fmt(a)} to {fmt(d)} · {n} night{n > 1 ? 's' : ''}</div></div>
    <div className="card"><b>Who's coming</b><div className="muted">Lead angler: you. Add others by name only (no email or phone needed). Prices are set by the venue.</div>
      {party.map((x, i) => <div key={i} className="row" style={{ alignItems: 'center' }}><span>{x.name} · {x.type}</span><button className="tag" style={{ border: 0, flex: 0 }} onClick={() => setParty(party.filter((_, j) => j !== i))}>Remove</button></div>)}
      <div className="row"><input data-testid="party-name" placeholder="Name (fake)" value={nm} onChange={e => setNm(e.target.value)} /><select data-testid="party-type" value={ty} onChange={e => setTy(e.target.value)}><option value="angler">Angler</option><option value="junior">Junior</option><option value="guest">Non-fishing guest</option></select></div>
      <button className="btn sec" data-testid="party-add" disabled={!nm.trim()} onClick={() => { setParty([...party, { name: nm.trim(), type: ty }]); setNm(''); }}>Add to party</button></div>
    <div className="card" data-testid="summary"><b>Summary</b><table><tbody>
      <tr><td>{group.length ? `${swimsN} swims` : 'Swim'} × {n} nights{anglers > 1 ? ` (${anglers} anglers)` : ''}</td><td>{gbp(n * pr('night') * (group.length ? swimsN + anglers - 1 : anglers))}</td></tr>
      {juniors > 0 && <tr><td>Juniors × {juniors}</td><td>{gbp(n * pr('junior') * juniors)}</td></tr>}{guests > 0 && <tr><td>Guests × {guests}</td><td>{gbp(n * pr('guest') * guests)}</td></tr>}
      <tr><td>Booking fee</td><td data-testid="fee"><b>£0.00</b></td></tr><tr><td><b>Total</b></td><td data-testid="total"><b>{gbp(total)}</b></td></tr>
      <tr><td>Pay now{v.deposit_percent ? ` (${v.deposit_percent}% deposit)` : ''}</td><td>{gbp(dep)}</td></tr>{dep < total && <tr><td>Pay venue on arrival</td><td>{gbp(total - dep)}</td></tr>}</tbody></table>
      <div className="muted">Cancellation: free up to {v.cancel_free_days} days before arrival, then {v.cancel_after === 'deposit_kept' ? 'deposit kept' : v.cancel_after.replace('_', ' ')}. You can cancel or change dates yourself in My bookings.</div></div>
    <div className="card" style={{ border: '2px dashed #999', textAlign: 'center' }} data-testid="payment-placeholder"><b>PAYMENT PLACEHOLDER</b><div className="muted">No Stripe in this test build. Later, Stripe will take card, Apple Pay and Google Pay details and pay the venue's own account. We will never see card numbers.</div></div>
    <label className="card" data-testid="marketing-optin" style={{ display: 'flex', gap: 12, alignItems: 'flex-start', minHeight: 44, cursor: 'pointer' }}><input type="checkbox" data-testid="marketing-checkbox" checked={mk} onChange={e => setMk(e.target.checked)} style={{ width: 24, height: 24, flex: '0 0 24px', marginTop: 2 }} /><span><b>{MARKETING_LABEL}</b><div className="muted">{MARKETING_SUBLINE}</div></span></label>
    {err && <div className="err" data-testid="confirm-error">{err}</div>}
    <button className="btn" data-testid="test-confirm" disabled={expired || busy} onClick={confirm}>TEST MODE: confirm without payment</button>
  </main></>;
}
