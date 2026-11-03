'use client';
// Pilot feedback form for venues (TEST). Saved to venue_feedback via submit_venue_feedback; nothing is emailed or messaged.
import { useEffect, useRef, useState } from 'react'; import { sb } from '@/lib/sb'; import { FEEDBACK_COPY as T, FEEDBACK_EMPTY, FEEDBACK_LIMITS, feedbackArgs, feedbackError, feedbackReply, type FeedbackForm } from '@shared';
export function FeedbackCard({ venueId }: { venueId: number }) {
  const [f, setF] = useState<FeedbackForm>(FEEDBACK_EMPTY); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null); const [busy, setBusy] = useState(false); const [done, setDone] = useState(false); const errRef = useRef<HTMLDivElement>(null); useEffect(() => { if (msg && !msg.ok) errRef.current?.scrollIntoView({ block: 'center' }); }, [msg]); const upd = (x: FeedbackForm) => { setF(x); if (msg && !msg.ok) setMsg(null); };
  async function send() { const e = feedbackError(f); if (e) return setMsg({ ok: false, text: e }); setBusy(true);
    const { data, error } = await sb().rpc('submit_venue_feedback', feedbackArgs(venueId, f)); setBusy(false); const r = feedbackReply(data, error); setMsg(r); if (r.ok) { setDone(true); setF(FEEDBACK_EMPTY); } }
  const area = (k: 'confusing' | 'missing' | 'comments', label: string) => <label>{label}<textarea data-testid={'fb-' + k} rows={3} maxLength={FEEDBACK_LIMITS[k]} value={f[k]} onChange={e => upd({ ...f, [k]: e.target.value })} style={{ width: '100%', font: 'inherit', padding: 8, borderRadius: 8, border: '1px solid #767676', boxSizing: 'border-box' }} /></label>;
  return <div className="card" data-testid="fb-card"><b>{T.title}</b><div className="muted">{T.intro}</div>
    {done ? <><div role="status" data-testid="fb-msg" style={{ color: '#1e6b42', fontWeight: 700, margin: '8px 0' }}>{msg?.text}</div><button className="btn sec" data-testid="fb-again" onClick={() => { setDone(false); setMsg(null); }}>{T.again}</button></> : <>
      <fieldset style={{ border: 0, padding: 0, margin: '8px 0' }}><legend>{T.ease}</legend><div className="row fb-opts">
        {[1, 2, 3, 4, 5].map(n => <label key={n} className={'tag' + (f.ease === n ? ' on' : '')} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, border: f.ease === n ? '3px solid #0d0d0d' : '1px solid #767676', minHeight: 44, minWidth: 44, fontWeight: 700, cursor: 'pointer' }}><input type="radio" name="fb-ease" value={n} data-testid={'fb-ease-' + n} checked={f.ease === n} onChange={() => upd({ ...f, ease: n })} style={{ margin: 0, accentColor: '#f2b632' }} />{n}</label>)}</div></fieldset>
      {area('confusing', T.confusing)}{area('missing', T.missing)}
      <fieldset style={{ border: 0, padding: 0, margin: '8px 0' }}><legend>{T.recommend}</legend><div className="row fb-opts">
        {T.recommendOpts.map(([k, l]) => <label key={k} className={'tag' + (f.recommend === k ? ' on' : '')} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, border: f.recommend === k ? '3px solid #0d0d0d' : '1px solid #767676', minHeight: 44, fontWeight: 700, cursor: 'pointer' }}><input type="radio" name="fb-rec" value={k} data-testid={'fb-rec-' + k} checked={f.recommend === k} onChange={() => upd({ ...f, recommend: k })} style={{ margin: 0, accentColor: '#f2b632' }} />{l}</label>)}</div></fieldset>
      {area('comments', T.comments)}
      {msg && !msg.ok && <div className="err" role="alert" data-testid="fb-msg" ref={errRef} style={{ scrollMarginBottom: 96 }}>{msg.text}</div>}
      <button className="btn" data-testid="fb-send" disabled={busy} onClick={send}>{busy ? 'Sending…' : T.send}</button>
</>}
  </div>;
}
