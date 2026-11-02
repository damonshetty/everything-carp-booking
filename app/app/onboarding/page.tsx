'use client';
import { PublicNumberToggle } from '@/lib/PublicNumberToggle';
// Venue onboarding wizard (TEST venues only). Each step saves to the database, so "Save and finish later" just leaves; coming back resumes at the first unfinished step.
import { useEffect, useRef, useState } from 'react'; import Link from 'next/link'; import { sb, gbp } from '@/lib/sb'; import { useUser } from '@/lib/useUser'; import { VENUE_COPY, policyPreview } from '@/lib/venueCopy';
const STEPS = [['claim', 'Claim your listing'], ['stripe', 'Get paid online (optional)'], ['lakes', 'Lakes & swims'], ['prices', 'Prices & deposit'], ['policy', 'Cancellation'], ['finish', 'Finish']] as const;
const f2 = (p: number) => '£' + (p / 100).toFixed(2);
// Cancellation presets. Nothing is pre-selected: the venue has to choose one (or set their own).
const PRESETS: [string, string, number, string][] = [['free7', 'Free up to 7 days, then deposit kept', 7, 'deposit_kept'], ['free14', 'Free up to 14 days, then deposit kept', 14, 'deposit_kept'],
  ['free3', 'Free up to 3 days, then no refund', 3, 'no_refund'], ['always', 'Full refund whenever they cancel', 0, 'full_refund'], ['none', 'No refunds once booked', 0, 'no_refund']];
const shortName = (n?: string) => (n || '').replace(/\s*\(TEST[^)]*\)/, '');
type Lake = { name: string; swims: string };
export default function Onboarding() {
  const u = useUser(); const [v, setV] = useState<any>(null); const [step, setStep] = useState<string>('claim'); const [msg, setMsg] = useState(''); const [draft, setDraft] = useState<any>(null); const [claim, setClaim] = useState<any>(null); const [code, setCode] = useState(''); const [codeMsg, setCodeMsg] = useState('');
  const [lakes, setLakes] = useState<Lake[]>([{ name: '', swims: '' }]); const [pr, setPr] = useState({ night: '', day: '', guest: '', junior: '', deposit: '30' }); const [pol, setPol] = useState({ days: '', after: '' }); const [preset, setPreset] = useState(''); const [changing, setChanging] = useState(false); const [skipped, setSkipped] = useState(false);
  const [pl, setPl] = useState(''); const [plMsg, setPlMsg] = useState(''); const [plSent, setPlSent] = useState(false); const [plBusy, setPlBusy] = useState(false);
  async function load(go = false) {
    const { data } = await sb().from('venues').select('id,slug,name,town,is_test,bookable,diary_mode,onboarding,claimed_by,deposit_percent,cancel_free_days,cancel_after').eq('id', 900010).single(); setV(data);
    const done: string[] = data?.onboarding?.done || [];
    const dr = (await sb().from('venue_drafts').select('*').eq('venue_id', 900010).eq('status', 'draft').maybeSingle()).data; setDraft(dr);
    // resume: straight after the claim, show our prepared draft; otherwise the first unfinished step (payments are optional, so never resume there)
    if (go) setStep(dr && done.includes('claim') && !done.includes('lakes') ? 'claim' : (STEPS.find(([k]) => k !== 'finish' && k !== 'stripe' && !done.includes(k)) || ['finish'])[0]);
    const ls = (await sb().from('lakes').select('name, swims(name)').eq('venue_id', 900010)).data || [];
    if (ls.length) setLakes(ls.map((l: any) => ({ name: l.name, swims: l.swims.map((s: any) => s.name).sort().join(', ') })));
    const ps = (await sb().from('prices').select('kind,amount_pence').eq('venue_id', 900010).is('swim_id', null)).data || [];
    if (ps.length) setPr(p => ({ ...p, ...Object.fromEntries(ps.map((x: any) => [x.kind, String(x.amount_pence / 100)])), deposit: String(data?.deposit_percent ?? p.deposit) }));
    if (data && (data.onboarding?.done || []).includes('policy')) { setPol({ days: String(data.cancel_free_days), after: data.cancel_after }); setPreset((PRESETS.find(x => x[2] === data.cancel_free_days && x[3] === data.cancel_after) || ['custom'])[0]); }
    if (u) setClaim((await sb().from('venue_claims').select('id,status,method,created_at,codes_sent,attempts').eq('venue_id', 900010).eq('user_id', u.id).order('created_at', { ascending: false }).limit(1).maybeSingle()).data);
  }
  const jumped = useRef(false); // jump to the first unfinished step once only, so a late sign-in refresh never skips a step
  useEffect(() => { if (u) { load(!jumped.current); jumped.current = true; } }, [u?.id]);
  const done: string[] = v?.onboarding?.done || []; const pct = Math.round(100 * done.filter(d => d !== 'finish').length / 5);
  // carry an accepted (or about-to-be-changed) draft straight into every field, so nothing falls back to defaults (e.g. deposit 30% instead of the draft's 25%)
  const fromDraft = (d: any) => { const p = d?.payload || {}; if (p.lakes?.length) setLakes(p.lakes.map((l: any) => ({ name: l.name, swims: (l.swims || []).join(', ') })));
    setPr(x => ({ ...x, ...Object.fromEntries(['night', 'day', 'guest', 'junior'].filter(k => p.prices?.[k] != null).map(k => [k, String(p.prices[k] / 100)])), ...(p.deposit_percent != null ? { deposit: String(p.deposit_percent) } : {}) })); };
  async function acceptDraft(edit: boolean) { const d = draft; const ok = await rpc('decide_draft', { p_draft: d.id, p_accept: true }); if (!ok) return; fromDraft(d); setChanging(edit); setStep(edit ? 'lakes' : 'stripe'); }
  const mine = v?.claimed_by && v.claimed_by === u?.id;
  async function rpc(fn: string, args: any, next?: string) { setMsg(''); const { data, error } = await sb().rpc(fn, args);
    if (error) { setMsg(error.message); return false; } if (data && data.ok === false) { setMsg(data.reason === 'missing' ? 'Still to do: ' + data.missing.join(', ') : data.reason === 'already_claimed' ? 'Someone has already claimed this listing.' : data.reason === 'payments_not_enabled' ? 'Online booking needs payouts switched on, at least one swim and a price. Payouts are a test stub here, so choose the free diary for now.' : data.reason === 'wrong_code' ? 'That code is not right. Check it and try again.' : data.reason === 'too_many_attempts' ? 'Too many wrong codes. Ask Everything Carp to check it. We will look at your claim and approve or reject it; nothing else you need to do here.' : data.reason === 'too_many_codes' ? 'Too many codes asked for. Ask Everything Carp to check it. We will look at your claim and approve or reject it; nothing else you need to do here.' : data.reason); if (data.reason === 'too_many_attempts' || data.reason === 'too_many_codes') load(); return false; }
    await load(); if (next) setStep(next); return true; }
  const pence = (s: string) => s.trim() === '' ? undefined : Math.round(parseFloat(s) * 100);
  const save: Record<string, (next?: string) => Promise<boolean>> = {
    claim: n => rpc('claim_test_venue', { p_venue: 900010 }, n), stripe: n => rpc('onb_stripe_stub', { p_venue: 900010 }, n),
    lakes: n => rpc('onb_save_lakes', { p_venue: 900010, p_lakes: lakes.map(l => ({ name: l.name, swims: l.swims.split(',').map(s => s.trim()).filter(Boolean) })) }, n),
    prices: n => rpc('onb_save_prices', { p_venue: 900010, p_prices: { night: pence(pr.night), day: pence(pr.day), guest: pence(pr.guest), junior: pence(pr.junior) }, p_deposit: pr.deposit ? +pr.deposit : null }, n),
    policy: async n => { if (!pol.after || pol.days === '') { setMsg('Choose a cancellation policy first.'); return false; } return rpc('onb_save_policy', { p_venue: 900010, p_free_days: +pol.days, p_after: pol.after }, n); } };
  async function sendPriceList(file?: File) { setPlMsg(''); let row: any = { venue_id: 900010, pasted: pl.trim() || null };
    if (file) { if (file.size > 2_000_000) { setPlMsg('That file is too big (2 MB max). Paste the prices instead.'); return; }
      const b64 = await new Promise<string>(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1] || ''); fr.readAsDataURL(file); }); row = { ...row, file_name: file.name, file_type: file.type, file_b64: b64 }; }
    if (!row.pasted && !row.file_b64) { setPlMsg('Paste your prices or choose a file first.'); return; }
    setPlBusy(true); const { error } = await sb().from('venue_price_lists').insert(row); setPlBusy(false);
    if (error) { setPlMsg("Couldn't send that. Please try again."); return; } setPl(''); setPlSent(true); }
  const idx = STEPS.findIndex(([k]) => k === step); const next = STEPS[idx + 1]?.[0];
  if (u === null) return <><header className="h">List your venue</header><main><Link className="btn" href="/login?next=/onboarding">Sign in to start</Link></main></>;
  if (!v) return <main>Loading…</main>;
  const call = <div className="muted" data-testid="onb-call"><a href="#book-a-call" aria-disabled="true" onClick={e => e.preventDefault()}>{VENUE_COPY.callLabel}</a> <span className="tag">{VENUE_COPY.callLink}</span></div>;
  const priceList = <div className="card" data-testid="onb-price-list"><b>Send us your price list</b><div className="muted">Paste it, or upload a photo or file. We'll set your lakes and prices up for you to check. Nothing is published or sent anywhere.</div>
    {plSent ? <div className="ok" role="status" data-testid="onb-pl-thanks">Thanks. We've got your price list and will use it to set things up for you. Nothing has been published.</div>
    : <><label htmlFor="onb-pl-paste" style={{ display: 'block', fontWeight: 600, marginTop: 8 }}>Paste your prices</label>
    <textarea id="onb-pl-paste" data-testid="onb-pl-paste" rows={4} style={{ display: 'block', width: '100%', boxSizing: 'border-box' }} value={pl} disabled={plBusy} onChange={e => setPl(e.target.value)} placeholder="e.g. 24 hours £30, 48 hours £55, day ticket £10" />
    <div className="row"><button className="btn sec" data-testid="onb-pl-send" disabled={plBusy} onClick={() => sendPriceList()}>Send pasted prices</button><label className="btn sec" style={{ cursor: 'pointer' }}>Upload a file<input type="file" data-testid="onb-pl-file" disabled={plBusy} accept="image/*,.pdf,.txt,.csv,.xlsx,.xls,.doc,.docx" style={{ display: 'none' }} onChange={e => e.target.files?.[0] && sendPriceList(e.target.files[0])} /></label></div></>}
    {plMsg && <div className="muted" role="status" data-testid="onb-pl-msg">{plMsg}</div>}</div>;
  return <><header className="h">Set up {shortName(v.name)}</header><main>
    <div className="card"><div data-testid="onb-progress-label" style={{ fontWeight: 700 }}>Step {idx + 1} of {STEPS.length}: {STEPS[idx][1]}{v.onboarding?.saved_at ? <span className="muted"> · progress saved</span> : ''}</div>
      <div hidden data-testid="onb-progress" aria-valuenow={pct} />
      <div className="steps">{STEPS.map(([k, l]) => <span key={k} className={(done.includes(k) ? 'done' : '') + (k === step ? ' cur' : '')}>{done.includes(k) ? '✓ ' : ''}{l}</span>)}</div></div>
    {msg && <div className="err" role="alert" data-testid="onb-msg">{msg}</div>}
    <div className="card" data-testid={'onb-step-' + step}>
      {step === 'claim' && <><h3 style={{ margin: '0 0 6px' }}>Claim your listing</h3>
        <p data-testid="onb-who">{VENUE_COPY.whoWeAre} {VENUE_COPY.fee}</p>
        <div data-testid="onb-next-steps"><b>What happens next</b><ol style={{ margin: '4px 0 8px', paddingLeft: 20 }}><li>You claim {shortName(v.name)}. Nothing changes on your public listing yet.</li>
          <li>We check you run the venue: a code to the phone number already published for it, or one of us checks. {VENUE_COPY.approval}</li><li>You check the details we've prepared, then choose how you take bookings.</li></ol>
          <div className="muted">TEST build: only TEST venues can be claimed.</div></div>
        {mine ? <><div className="ok" data-testid="onb-claimed">You own this listing.</div>
          {draft ? <div className="card" data-testid="onb-draft"><b>We've set this up for you</b><div className="muted">Everything Carp prepared a draft from your published details. Check it and accept it, or change anything first.</div>{draft.source_url && <div className="muted" data-testid="onb-draft-source">From your website, checked {new Date(draft.checked_at + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'long', year: 'numeric' })}</div>}
            {(draft.payload.lakes || []).map((l: any, i: number) => <div key={i} data-testid="onb-draft-lake">{l.name}: {l.swims.join(', ')}</div>)}
            {draft.payload.prices && <div data-testid="onb-draft-prices">Night {draft.payload.prices.night ? gbp(draft.payload.prices.night) : 'price not published'} · Day {draft.payload.prices.day ? gbp(draft.payload.prices.day) : 'not published'} · Deposit {draft.payload.deposit_percent || 0}%</div>}
            <div className="row"><button className="btn" data-testid="onb-draft-accept" onClick={() => acceptDraft(false)}>Accept and continue</button><button className="btn sec" data-testid="onb-draft-change" onClick={() => acceptDraft(true)}>Change something</button></div></div>
            : <button className="btn" data-testid="onb-claim-continue" onClick={() => setStep('stripe')}>Continue</button>}</>
          : claim?.status === 'pending' ? <div data-testid="onb-claim-pending"><div className="tag">Claim pending</div>{((claim.codes_sent ?? 0) >= 3 || (claim.attempts ?? 0) >= 5) && <div className="err" role="status" data-testid="onb-claim-stuck">The code route is used up for this claim ({(claim.attempts ?? 0) >= 5 ? 'too many wrong codes' : 'too many codes asked for'}). Ask Everything Carp to check it. We will look at your claim and approve or reject it; nothing else you need to do here.</div>} <span className="muted">Sent {new Date(claim.created_at).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' })}. We'll check it.</span>
            <p className="muted">Faster: get a code sent to the venue's published phone. TEST: the code is only written to a test outbox and is never sent.</p>
            <button className="btn sec" data-testid="onb-claim-code" onClick={async () => { setCodeMsg(''); const { data, error } = await sb().rpc('request_claim_code', { p_claim: claim.id }); setCodeMsg(error ? error.message : data?.ok ? 'Code written to the test outbox for ' + data.to + ' (never sent).' : data?.reason === 'too_many_codes' ? 'Too many codes asked for. Ask Everything Carp to check it. We will look at your claim and approve or reject it; nothing else you need to do here.' : data?.reason === 'no_published_contact' ? 'This venue has no published phone, so an admin will check your claim.' : String(data?.reason)); load(); }}>Send me a code (test stub)</button>
            <div className="row"><label>Code<input inputMode="numeric" autoComplete="one-time-code" data-testid="onb-claim-input" value={code} onChange={e => setCode(e.target.value)} /></label>
              <button className="btn" data-testid="onb-claim-verify" onClick={async () => { if (await rpc('verify_claim_code', { p_claim: claim.id, p_code: code.trim() })) setStep(draft ? 'claim' : 'stripe'); }}>Check code</button></div>
            {codeMsg && <div className="muted" role="status" data-testid="onb-claim-code-msg">{codeMsg}</div>}</div>
          : <>{claim?.status === 'rejected' && <div className="err" data-testid="onb-claim-rejected">Your last claim was not approved. You can try again.</div>}<button className="btn" data-testid="onb-claim" onClick={() => save.claim()}>Claim {v.name}</button></>}</>}
      {step === 'stripe' && <><h3 style={{ margin: '0 0 6px' }}>Get paid online (optional)</h3>
        <p data-testid="onb-stripe-copy">Anglers' payments go straight into your own bank account via Stripe. We never hold your money.</p>
        <div className="muted">TEST build: this only pretends to set it up. No Stripe account is made and no money moves.</div>
        {done.includes('stripe') ? <div className="ok" data-testid="onb-stripe-done">Online payments set up (test).</div>
          : <div className="stack"><button className="btn" data-testid="onb-stripe" onClick={() => save.stripe()}>Set up online payments (test)</button>
            <button className="btn sec" data-testid="onb-stripe-skip" onClick={() => { setSkipped(true); setStep('lakes'); }}>Skip, I'll just use the free diary</button></div>}</>}
      {step === 'lakes' && <><h3 style={{ margin: '0 0 6px' }}>Lakes and swims</h3>{changing && <div className="ok" data-testid="onb-changing">We've put our draft in. Change anything below, then save.</div>}
        {lakes.map((l, i) => <div key={i} className="stack"><label>Lake name<input data-testid={'onb-lake-' + i} value={l.name} onChange={e => setLakes(lakes.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} /></label>
          <label>Swims (comma separated)<input data-testid={'onb-swims-' + i} value={l.swims} placeholder="Peg 1, Peg 2" onChange={e => setLakes(lakes.map((x, j) => j === i ? { ...x, swims: e.target.value } : x))} /></label></div>)}
        <button className="btn sec" onClick={() => setLakes([...lakes, { name: '', swims: '' }])}>Add another lake</button>{!done.includes('lakes') && priceList}</>}
      {step === 'prices' && <><h3 style={{ margin: '0 0 6px' }}>Prices and deposit</h3><div className="row dates">{(['night', 'day', 'guest', 'junior'] as const).map(k => <label key={k}>{k[0].toUpperCase() + k.slice(1)} £<input inputMode="decimal" data-testid={'onb-price-' + k} value={pr[k]} onChange={e => setPr({ ...pr, [k]: e.target.value })} /></label>)}</div>
        <label>Deposit taken online (%)<input inputMode="numeric" data-testid="onb-deposit" value={pr.deposit} onChange={e => setPr({ ...pr, deposit: e.target.value })} /></label><div className="muted" data-testid="onb-price-preview">{pr.night ? f2(Math.round(+pr.night * 100)) + ' a night' : 'Night price: not published'}{pr.night && pr.deposit ? ` · deposit example: ${pr.deposit}% of ${f2(Math.round(+pr.night * 200))} (2 nights) = ${f2(Math.round(+pr.night * 2 * +pr.deposit))} taken now` : ''}</div><div className="muted" data-testid="onb-fee">{VENUE_COPY.fee}</div></>}
      {step === 'policy' && <><h3 style={{ margin: '0 0 6px' }}>Cancellation</h3><div className="muted">Choose what happens if an angler cancels. Nothing is chosen for you.</div>
        <div role="radiogroup" aria-label="Cancellation policy" className="stack" data-testid="onb-presets">{[...PRESETS, ['custom', 'Something else (set your own)', 0, ''] as [string, string, number, string]].map(([k, l, d, a]) => <label key={k} className="row" style={{ alignItems: 'center', gap: 8 }}>
          <input type="radio" name="policy" data-testid={'onb-preset-' + k} checked={preset === k} onChange={() => { setPreset(k); if (k !== 'custom') setPol({ days: String(d), after: a }); else setPol({ days: pol.days || '7', after: pol.after || 'deposit_kept' }); }} style={{ width: 22, height: 22 }} />{l}</label>)}</div>
        {preset === 'custom' && <><label>Free cancellation up to (days before arrival)<input inputMode="numeric" data-testid="onb-free-days" value={pol.days} onChange={e => setPol({ ...pol, days: e.target.value })} /></label>
          <label>After that<select data-testid="onb-after" value={pol.after} onChange={e => setPol({ ...pol, after: e.target.value })}><option value="deposit_kept">Venue keeps the deposit</option><option value="no_refund">No refund</option><option value="full_refund">Full refund anyway</option></select></label></>}
        <div className="card" data-testid="onb-policy-preview"><b>What anglers will see</b><div>{pol.after && pol.days !== '' ? policyPreview(+pol.days, pol.after, pr.deposit ? +pr.deposit : v.deposit_percent) : 'Choose an option above to see it.'}</div></div></>}
      {step === 'finish' && <><h3 style={{ margin: '0 0 6px' }}>Nearly done</h3>
        <div data-testid="onb-checklist"><b>What happens next</b><ul style={{ listStyle: 'none', paddingLeft: 0, margin: '4px 0 8px' }}>
          {([['claim', 'Your listing is claimed'], ['lakes', 'Lakes and swims added'], ['prices', 'Prices and deposit set'], ['policy', 'Cancellation policy chosen']] as const).map(([k, l]) => <li key={k} data-testid={'onb-check-' + k}>{done.includes(k) ? '✓' : '○'} {l}</li>)}
          <li>○ We check your setup before anything goes live. {VENUE_COPY.approval}</li><li>○ Add phone and cash bookings in your free diary any time</li><li>○ Import the bookings you already have (CSV or Excel)</li></ul>{priceList}
          <PublicNumberToggle venueId={900010} />{call}<p className="muted" data-testid="onb-signoff">{VENUE_COPY.signoff} · {VENUE_COPY.contact}</p></div>{v.onboarding?.finished_at ? <div className="ok" data-testid="onb-finished">Done: {v.bookable ? 'online booking is on (test)' : 'free diary mode: record phone and cash bookings on your dashboard'}. <Link href="/dashboard">Open dashboard</Link></div> : <>
        {done.includes('stripe') ? <button className="btn" data-testid="onb-finish-online" onClick={() => rpc('onb_finish', { p_venue: 900010, p_online: true })}>Take bookings online (test)</button>
          : <div className="muted" data-testid="onb-online-later">You can switch on online payments later from Setup.</div>}
        <button className={skipped || !done.includes('stripe') ? 'btn' : 'btn sec'} data-testid="onb-finish-diary" onClick={() => rpc('onb_finish', { p_venue: 900010, p_online: false })}>Free diary only (no online payments)</button></>}</>}
    </div>
    {step !== 'claim' && step !== 'finish' && <div className="row"><button className="btn sec" data-testid="onb-back" onClick={() => setStep(STEPS[idx - 1][0])}>Back</button>
      {(step !== 'stripe' || done.includes('stripe')) && <button className="btn" data-testid="onb-next" onClick={() => step === 'stripe' ? setStep(next) : save[step](next)}>{step === 'stripe' ? 'Continue' : 'Save and continue'}</button>}</div>}
    {step !== 'finish' && call}
    {step !== 'finish' && mine && <button className="btn sec" data-testid="onb-later" onClick={async () => { if (step !== 'claim' && step !== 'stripe') await save[step](); location.href = '/dashboard'; }}>Save and finish later</button>}
  </main></>;
}
