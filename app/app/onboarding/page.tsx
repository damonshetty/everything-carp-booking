'use client';
// Venue onboarding wizard (TEST venues only). Each step saves to the database, so "Save and finish later" just leaves; coming back resumes at the first unfinished step.
import { useEffect, useRef, useState } from 'react'; import Link from 'next/link'; import { sb, gbp } from '@/lib/sb'; import { useUser } from '@/lib/useUser';
const STEPS = [['claim', 'Claim listing'], ['stripe', 'Payouts (Stripe)'], ['lakes', 'Lakes & swims'], ['prices', 'Prices & deposit'], ['policy', 'Cancellation'], ['finish', 'Finish']] as const;
const f2 = (p: number) => '£' + (p / 100).toFixed(2);
type Lake = { name: string; swims: string };
export default function Onboarding() {
  const u = useUser(); const [v, setV] = useState<any>(null); const [step, setStep] = useState<string>('claim'); const [msg, setMsg] = useState(''); const [draft, setDraft] = useState<any>(null); const [claim, setClaim] = useState<any>(null); const [code, setCode] = useState(''); const [codeMsg, setCodeMsg] = useState('');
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
    if (u) setClaim((await sb().from('venue_claims').select('id,status,method,created_at,codes_sent,attempts').eq('venue_id', 900010).eq('user_id', u.id).order('created_at', { ascending: false }).limit(1).maybeSingle()).data);
    setDraft((await sb().from('venue_drafts').select('*').eq('venue_id', 900010).eq('status', 'draft').maybeSingle()).data);
  }
  const jumped = useRef(false); // jump to the first unfinished step once only, so a late sign-in refresh never skips a step
  useEffect(() => { if (u) { load(!jumped.current); jumped.current = true; } }, [u?.id]);
  const done: string[] = v?.onboarding?.done || []; const pct = Math.round(100 * done.filter(d => d !== 'finish').length / 5);
  const mine = v?.claimed_by && v.claimed_by === u?.id;
  async function rpc(fn: string, args: any, next?: string) { setMsg(''); const { data, error } = await sb().rpc(fn, args);
    if (error) { setMsg(error.message); return false; } if (data && data.ok === false) { setMsg(data.reason === 'missing' ? 'Still to do: ' + data.missing.join(', ') : data.reason === 'already_claimed' ? 'Someone has already claimed this listing.' : data.reason === 'payments_not_enabled' ? 'Online booking needs payouts switched on, at least one swim and a price. Payouts are a test stub here, so choose the free diary for now.' : data.reason === 'wrong_code' ? 'That code is not right. Check it and try again.' : data.reason === 'too_many_attempts' ? 'Too many wrong codes. Ask Everything Carp to check it. We will look at your claim and approve or reject it; nothing else you need to do here.' : data.reason === 'too_many_codes' ? 'Too many codes asked for. Ask Everything Carp to check it. We will look at your claim and approve or reject it; nothing else you need to do here.' : data.reason); if (data.reason === 'too_many_attempts' || data.reason === 'too_many_codes') load(); return false; }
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
      {step === 'claim' && <><b>1. Claim this listing</b><p className="muted">Only TEST venues can be claimed in this build. A claim stays pending until we check it: an admin approves it, or you enter a code sent to the phone number already published for this venue. Nothing changes on the public listing while it is pending.</p>
        {mine ? <div className="ok" data-testid="onb-claimed">You own this listing.</div>
          : claim?.status === 'pending' ? <div data-testid="onb-claim-pending"><div className="tag">Claim pending</div>{((claim.codes_sent ?? 0) >= 3 || (claim.attempts ?? 0) >= 5) && <div className="err" role="status" data-testid="onb-claim-stuck">The code route is used up for this claim ({(claim.attempts ?? 0) >= 5 ? 'too many wrong codes' : 'too many codes asked for'}). Ask Everything Carp to check it. We will look at your claim and approve or reject it; nothing else you need to do here.</div>} <span className="muted">Sent {new Date(claim.created_at).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' })}. We'll check it.</span>
            <p className="muted">Faster: get a code sent to the venue's published phone. TEST: the code is only written to a test outbox and is never sent.</p>
            <button className="btn sec" data-testid="onb-claim-code" onClick={async () => { setCodeMsg(''); const { data, error } = await sb().rpc('request_claim_code', { p_claim: claim.id }); setCodeMsg(error ? error.message : data?.ok ? 'Code written to the test outbox for ' + data.to + ' (never sent).' : data?.reason === 'too_many_codes' ? 'Too many codes asked for. Ask Everything Carp to check it. We will look at your claim and approve or reject it; nothing else you need to do here.' : data?.reason === 'no_published_contact' ? 'This venue has no published phone, so an admin will check your claim.' : String(data?.reason)); load(); }}>Send me a code (test stub)</button>
            <div className="row"><label>Code<input inputMode="numeric" autoComplete="one-time-code" data-testid="onb-claim-input" value={code} onChange={e => setCode(e.target.value)} /></label>
              <button className="btn" data-testid="onb-claim-verify" onClick={async () => { if (await rpc('verify_claim_code', { p_claim: claim.id, p_code: code.trim() })) setStep('stripe'); }}>Check code</button></div>
            {codeMsg && <div className="muted" role="status" data-testid="onb-claim-code-msg">{codeMsg}</div>}</div>
          : <>{claim?.status === 'rejected' && <div className="err" data-testid="onb-claim-rejected">Your last claim was not approved. You can try again.</div>}<button className="btn" data-testid="onb-claim" onClick={() => save.claim()}>Claim {v.name}</button></>}</>}
      {step === 'stripe' && <div className="stub card"><b>2. Connect payouts: Stripe Express (TEST STUB)</b>
        <p className="muted">This is a placeholder. No Stripe account is created, no Stripe call is made and no keys are used. It only records a fake test account id so the next steps can be tried.</p>
        {done.includes('stripe') ? <div className="ok" data-testid="onb-stripe-done">Stub connected: acct_TEST_STUB_{v.id} (charges off)</div> : <button className="btn" data-testid="onb-stripe" onClick={() => save.stripe()}>Use the test stub</button>}
        <p className="muted">Skip this if you only want the free diary (phone and cash bookings).</p></div>}
      {step === 'lakes' && <><b>3. Lakes and swims</b>
        {draft && <div className="card" data-testid="onb-draft"><b>We've set this up for you</b><div className="muted">Everything Carp prepared a draft. Check it and accept, or decline and enter your own.</div>{draft.source_url && <div className="muted" data-testid="onb-draft-source">From your website, checked {new Date(draft.checked_at + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'long', year: 'numeric' })}</div>}
          {(draft.payload.lakes || []).map((l: any, i: number) => { const typed = lakes.find(x => x.name.trim().toLowerCase() === String(l.name).toLowerCase()); const tag = !lakes.some(x => x.name.trim()) ? '' : !typed ? ' (new)' : typed.swims.split(',').map(t => t.trim()).filter(Boolean).sort().join(', ') === [...l.swims].sort().join(', ') ? ' (same as yours)' : ' (different from yours: ' + (typed.swims || 'no swims') + ')';
            return <div key={i} data-testid="onb-draft-lake">{l.name}: {l.swims.join(', ')}<span className="muted">{tag}</span></div>; })}
          {draft.payload.prices && <div>Night {draft.payload.prices.night ? gbp(draft.payload.prices.night) : 'price not published'} · Day {gbp(draft.payload.prices.day)} · Deposit {draft.payload.deposit_percent || 0}%</div>}
          <div className="row"><button className="btn" data-testid="onb-draft-accept" onClick={() => rpc('decide_draft', { p_draft: draft.id, p_accept: true })}>Accept draft</button><button className="btn sec" data-testid="onb-draft-decline" onClick={() => rpc('decide_draft', { p_draft: draft.id, p_accept: false })}>Decline</button></div></div>}
        {lakes.map((l, i) => <div key={i} className="stack"><label>Lake name<input data-testid={'onb-lake-' + i} value={l.name} onChange={e => setLakes(lakes.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} /></label>
          <label>Swims (comma separated)<input data-testid={'onb-swims-' + i} value={l.swims} placeholder="Peg 1, Peg 2" onChange={e => setLakes(lakes.map((x, j) => j === i ? { ...x, swims: e.target.value } : x))} /></label></div>)}
        <button className="btn sec" onClick={() => setLakes([...lakes, { name: '', swims: '' }])}>Add another lake</button></>}
      {step === 'prices' && <><b>4. Prices and deposit</b><div className="row dates">{(['night', 'day', 'guest', 'junior'] as const).map(k => <label key={k}>{k[0].toUpperCase() + k.slice(1)} £<input inputMode="decimal" data-testid={'onb-price-' + k} value={pr[k]} onChange={e => setPr({ ...pr, [k]: e.target.value })} /></label>)}</div>
        <label>Deposit taken online (%)<input inputMode="numeric" data-testid="onb-deposit" value={pr.deposit} onChange={e => setPr({ ...pr, deposit: e.target.value })} /></label><div className="muted" data-testid="onb-price-preview">{pr.night ? f2(Math.round(+pr.night * 100)) + ' a night' : 'Night price: not published'}{pr.night && pr.deposit ? ` · deposit example: ${pr.deposit}% of ${f2(Math.round(+pr.night * 200))} (2 nights) = ${f2(Math.round(+pr.night * 2 * +pr.deposit))} taken now` : ''}</div><div className="muted">No booking fee, ever.</div></>}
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
