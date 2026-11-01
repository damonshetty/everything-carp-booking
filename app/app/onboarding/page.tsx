'use client';
// Venue onboarding wizard (TEST venues only). Each step saves to the database, so "Save and finish later" just leaves; coming back resumes at the first unfinished step.
import { useEffect, useRef, useState } from 'react'; import Link from 'next/link'; import { sb, gbp } from '@/lib/sb'; import { useUser } from '@/lib/useUser';
const STEPS = [['claim', 'Claim listing'], ['stripe', 'Payouts (Stripe)'], ['lakes', 'Lakes & swims'], ['prices', 'Prices & deposit'], ['policy', 'Cancellation'], ['finish', 'Finish']] as const;
type Lake = { name: string; swims: string };
export default function Onboarding() {
  const u = useUser(); const [v, setV] = useState<any>(null); const [step, setStep] = useState<string>('claim'); const [msg, setMsg] = useState(''); const [draft, setDraft] = useState<any>(null);
  const [lakes, setLakes] = useState<Lake[]>([{ name: '', swims: '' }]); const [pr, setPr] = useState({ night: '', day: '', guest: '', junior: '', deposit: '30' }); const [pol, setPol] = useState({ days: '7', after: 'deposit_kept' });
  async function load(go = false) {
    const { data } = await sb().from('venues').select('id,slug,name,town,is_test,bookable,diary_mode,onboarding,claimed_by,deposit_percent,cancel_free_days,cancel_after').eq('id', 900010).single(); setV(data);
    const done: string[] = data?.onboarding?.done || [];
    if (go) setStep((STEPS.find(([k]) => k !== 'finish' && !done.includes(k)) || ['finish'])[0]);
    const ls = (await sb().from('lakes').select('name, swims(name)').eq('venue_id', 900010)).data || [];
    if (ls.length) setLakes(ls.map((l: any) => ({ name: l.name, swims: l.swims.map((s: any) => s.name).sort().join(', ') })));
    const ps = (await sb().from('prices').select('kind,amount_pence').eq('venue_id', 900010).is('swim_id', null)).data || [];
    if (ps.length) setPr(p => ({ ...p, ...Object.fromEntries(ps.map((x: any) => [x.kind, String(x.amount_pence / 100)])), deposit: String(data?.deposit_percent ?? p.deposit) }));
    if (data) setPol({ days: String(data.cancel_free_days), after: data.cancel_after });
    setDraft((await sb().from('venue_drafts').select('*').eq('venue_id', 900010).eq('status', 'draft').maybeSingle()).data);
  }
  const jumped = useRef(false); // jump to the first unfinished step once only, so a late sign-in refresh never skips a step
  useEffect(() => { if (u) { load(!jumped.current); jumped.current = true; } }, [u?.id]);
  const done: string[] = v?.onboarding?.done || []; const pct = Math.round(100 * done.filter(d => d !== 'finish').length / 5);
  const mine = v?.claimed_by && v.claimed_by === u?.id;
  async function rpc(fn: string, args: any, next?: string) { setMsg(''); const { data, error } = await sb().rpc(fn, args);
    if (error) { setMsg(error.message); return false; } if (data && data.ok === false) { setMsg(data.reason === 'missing' ? 'Still to do: ' + data.missing.join(', ') : data.reason === 'already_claimed' ? 'Someone has already claimed this listing.' : data.reason); return false; }
    await load(); if (next) setStep(next); return true; }
  const pence = (s: string) => s.trim() === '' ? undefined : Math.round(parseFloat(s) * 100);
  const save: Record<string, (next?: string) => Promise<boolean>> = {
    claim: n => rpc('claim_test_venue', { p_venue: 900010 }, n), stripe: n => rpc('onb_stripe_stub', { p_venue: 900010 }, n),
    lakes: n => rpc('onb_save_lakes', { p_venue: 900010, p_lakes: lakes.map(l => ({ name: l.name, swims: l.swims.split(',').map(s => s.trim()).filter(Boolean) })) }, n),
    prices: n => rpc('onb_save_prices', { p_venue: 900010, p_prices: { night: pence(pr.night), day: pence(pr.day), guest: pence(pr.guest), junior: pence(pr.junior) }, p_deposit: pr.deposit ? +pr.deposit : null }, n),
    policy: n => rpc('onb_save_policy', { p_venue: 900010, p_free_days: +pol.days, p_after: pol.after }, n) };
  const idx = STEPS.findIndex(([k]) => k === step); const next = STEPS[idx + 1]?.[0];
  if (u === null) return <><header className="h">List your venue</header><main><Link className="btn" href="/login?next=/onboarding">Sign in to start</Link></main></>;
  if (!v) return <main>Loading…</main>;
  return <><header className="h">List your venue: {v.name}</header><main>
    <div className="card"><div className="muted" data-testid="onb-progress-label">{pct}% set up{v.onboarding?.saved_at ? ' · progress saved' : ''}</div>
      <div className="prog" role="progressbar" aria-label="Setup progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} data-testid="onb-progress"><div style={{ width: pct + '%' }} /></div>
      <div className="steps">{STEPS.map(([k, l]) => <span key={k} className={(done.includes(k) ? 'done' : '') + (k === step ? ' cur' : '')}>{done.includes(k) ? '✓ ' : ''}{l}</span>)}</div></div>
    {msg && <div className="err" role="alert" data-testid="onb-msg">{msg}</div>}
    <div className="card" data-testid={'onb-step-' + step}>
      {step === 'claim' && <><b>1. Claim this listing</b><p className="muted">Only TEST venues can be claimed in this build. Claiming makes you the owner on the venue dashboard.</p>
        {mine ? <div className="ok" data-testid="onb-claimed">You own this listing.</div> : <button className="btn" data-testid="onb-claim" onClick={() => save.claim('stripe')}>Claim {v.name}</button>}</>}
      {step === 'stripe' && <div className="stub card"><b>2. Connect payouts: Stripe Express (TEST STUB)</b>
        <p className="muted">This is a placeholder. No Stripe account is created, no Stripe call is made and no keys are used. It only records a fake test account id so the next steps can be tried.</p>
        {done.includes('stripe') ? <div className="ok" data-testid="onb-stripe-done">Stub connected: acct_TEST_STUB_{v.id} (charges off)</div> : <button className="btn" data-testid="onb-stripe" onClick={() => save.stripe()}>Use the test stub</button>}
        <p className="muted">Skip this if you only want the free diary (phone and cash bookings).</p></div>}
      {step === 'lakes' && <><b>3. Lakes and swims</b>
        {draft && <div className="card" data-testid="onb-draft"><b>We've set this up for you</b><div className="muted">Carp Directory prepared a draft. Check it and accept, or decline and enter your own.</div>
          {(draft.payload.lakes || []).map((l: any, i: number) => <div key={i}>{l.name}: {l.swims.join(', ')}</div>)}
          {draft.payload.prices && <div>Night {gbp(draft.payload.prices.night)} · Day {gbp(draft.payload.prices.day)} · Deposit {draft.payload.deposit_percent || 0}%</div>}
          <div className="row"><button className="btn" data-testid="onb-draft-accept" onClick={() => rpc('decide_draft', { p_draft: draft.id, p_accept: true })}>Accept draft</button><button className="btn sec" data-testid="onb-draft-decline" onClick={() => rpc('decide_draft', { p_draft: draft.id, p_accept: false })}>Decline</button></div></div>}
        {lakes.map((l, i) => <div key={i} className="stack"><label>Lake name<input data-testid={'onb-lake-' + i} value={l.name} onChange={e => setLakes(lakes.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} /></label>
          <label>Swims (comma separated)<input data-testid={'onb-swims-' + i} value={l.swims} placeholder="Peg 1, Peg 2" onChange={e => setLakes(lakes.map((x, j) => j === i ? { ...x, swims: e.target.value } : x))} /></label></div>)}
        <button className="btn sec" onClick={() => setLakes([...lakes, { name: '', swims: '' }])}>Add another lake</button></>}
      {step === 'prices' && <><b>4. Prices and deposit</b><div className="row dates">{(['night', 'day', 'guest', 'junior'] as const).map(k => <label key={k}>{k[0].toUpperCase() + k.slice(1)} £<input inputMode="decimal" data-testid={'onb-price-' + k} value={pr[k]} onChange={e => setPr({ ...pr, [k]: e.target.value })} /></label>)}</div>
        <label>Deposit taken online (%)<input inputMode="numeric" data-testid="onb-deposit" value={pr.deposit} onChange={e => setPr({ ...pr, deposit: e.target.value })} /></label><div className="muted">No booking fee, ever.</div></>}
      {step === 'policy' && <><b>5. Cancellation policy</b><label>Free cancellation up to (days before arrival)<input inputMode="numeric" data-testid="onb-free-days" value={pol.days} onChange={e => setPol({ ...pol, days: e.target.value })} /></label>
        <label>After that<select data-testid="onb-after" value={pol.after} onChange={e => setPol({ ...pol, after: e.target.value })}><option value="deposit_kept">Venue keeps the deposit</option><option value="no_refund">No refund</option><option value="full_refund">Full refund anyway</option></select></label></>}
      {step === 'finish' && <><b>Finish</b>{v.onboarding?.finished_at ? <div className="ok" data-testid="onb-finished">Done: {v.bookable ? 'online booking is on (test)' : 'free diary mode: record phone and cash bookings on your dashboard'}. <Link href="/dashboard">Open dashboard</Link></div> : <>
        <button className="btn" data-testid="onb-finish-online" onClick={() => rpc('onb_finish', { p_venue: 900010, p_online: true })}>Take bookings online (test)</button>
        <button className="btn sec" data-testid="onb-finish-diary" onClick={() => rpc('onb_finish', { p_venue: 900010, p_online: false })}>Free diary only (no online payments)</button></>}</>}
    </div>
    {step !== 'claim' && step !== 'finish' && <div className="row"><button className="btn sec" data-testid="onb-back" onClick={() => setStep(STEPS[idx - 1][0])}>Back</button>
      <button className="btn" data-testid="onb-next" onClick={() => step === 'stripe' && !done.includes('stripe') ? setStep(next) : save[step](next)}>{step === 'stripe' && !done.includes('stripe') ? 'Skip' : 'Save and continue'}</button></div>}
    {step !== 'finish' && mine && <button className="btn sec" data-testid="onb-later" onClick={async () => { if (step !== 'claim' && step !== 'stripe') await save[step](); location.href = '/dashboard'; }}>Save and finish later</button>}
  </main></>;
}
