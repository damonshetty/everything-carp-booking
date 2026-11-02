'use client';
// Admin/dev view of the TEST message outbox: angler booking confirmations, reminders (24 h before arrival) and cancellations.
// Transactional only (the database refuses any other category) and never sent (sent_at must stay empty).
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { sb } from '@/lib/sb'; import { useUser } from '@/lib/useUser';
export default function AdminOutbox() {
  const u = useUser(); const [admin, setAdmin] = useState<boolean | null>(null); const [rows, setRows] = useState<any[] | null>(null); const [kind, setKind] = useState('all'); const [err, setErr] = useState(''); const [pv, setPv] = useState<any>(null);
  useEffect(() => { if (!u) return; sb().rpc('am_i_admin').then(r => setAdmin(!!r.data)); }, [u]);
  useEffect(() => { if (!admin) return; let q = sb().from('message_outbox').select('id,kind,category,subject,body,send_after,created_at,void,sent_at,venue_id,booking_id,attachment_name,attachment_mime,attachment').order('created_at', { ascending: false }).limit(50);
    if (kind !== 'all') q = q.eq('kind', kind); q.then(r => { if (r.error) { setErr("Couldn't load the outbox."); setRows([]); } else { setErr(''); setRows(r.data || []); } }); }, [admin, kind]);
  const when = (t: string) => new Date(t).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' });
  if (u === null) return <><header className="h">Outbox</header><main><Link className="btn" href="/login?next=/admin/outbox">Sign in</Link></main></>;
  if (admin === false) return <><header className="h">Outbox</header><main><div className="card err" data-testid="admin-only">Admins only.</div></main></>;
  return <><header className="h">Message outbox (TEST)</header><main>
    <div className="card stub" data-testid="admin-outbox-note">TEST: messages are only stored here and never sent. Booking messages are transactional (from the angler's own booking), so they don't use marketing consent and carry no offers.</div>
    <div>{['all', 'confirmation', 'reminder', 'cancellation'].map(k => <button key={k} data-testid={'outbox-kind-' + k} className={'tag' + (kind === k ? ' on' : '')} style={{ border: 0 }} onClick={() => setKind(k)}>{k === 'all' ? 'All' : k[0].toUpperCase() + k.slice(1)}</button>)}</div>
    {err && <div className="err" data-testid="admin-outbox-error">{err}</div>}
    {pv && <div className="card" data-testid="outbox-preview" style={{ border: '2px solid #1f5135', maxWidth: 640 }}><div className="muted">Preview only: this email has not been sent.</div>
      <div><b>To:</b> the angler on booking {pv.booking_id.slice(0, 8)}… (address hidden)</div><div><b>Subject:</b> {pv.subject}</div><hr />
      <div style={{ whiteSpace: 'pre-line', fontFamily: 'Georgia, serif', lineHeight: 1.5 }} data-testid="outbox-preview-body">{pv.body}</div>
      {pv.attachment_name && <div style={{ marginTop: 8 }}>📎 <span data-testid="outbox-preview-attachment">{pv.attachment_name}</span> ({pv.attachment_mime?.split(';')[0]})</div>}
      <button className="btn sec" data-testid="outbox-preview-close" onClick={() => setPv(null)}>Close preview</button></div>}
    {rows?.length === 0 && !err && <div className="muted">No messages.</div>}
    {rows?.map(m => <div key={m.id} className="card" data-testid={'admin-outbox-' + m.kind} data-booking={m.booking_id}><b>{m.subject}</b> <span className="tag">{m.kind}</span><span className="tag">{m.category}</span>{m.void && <span className="tag">voided</span>}
      <div style={{ whiteSpace: 'pre-line' }}>{m.body}</div>{m.attachment && <div data-testid="outbox-attachment"><a download={m.attachment_name} href={'data:text/calendar;charset=utf-8,' + encodeURIComponent(m.attachment)}>📎 {m.attachment_name}</a></div>}
      <button className="btn sec" data-testid="outbox-preview-open" onClick={() => setPv(m)}>Preview message</button><div className="muted">{m.kind === 'reminder' ? 'Due ' + when(m.send_after) : 'Written ' + when(m.created_at)} · venue {m.venue_id} · <span data-testid="not-sent">not sent</span></div></div>)}
    <Link href="/admin/setup">Back to admin</Link>
  </main></>;
}
