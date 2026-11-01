'use client';
// Test outbox: confirmation and reminder messages are written to a table only. Nothing is ever sent (the database refuses to mark a row sent).
import { useEffect, useState } from 'react'; import Link from 'next/link'; import { sb } from '@/lib/sb'; import { useUser } from '@/lib/useUser';
export default function Outbox() {
  const u = useUser(); const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { if (u) sb().from('message_outbox').select('*').eq('to_user', u.id).order('created_at', { ascending: false }).limit(30).then(r => setRows(r.data || [])); }, [u]);
  if (u === null) return <><header className="h">Messages</header><main><Link className="btn" href="/login?next=/outbox">Sign in</Link></main></>;
  const when = (t: string) => new Date(t).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' });
  return <><header className="h">Messages (test outbox)</header><main>
    <div className="card stub" data-testid="outbox-note">TEST: these messages are only stored here and never sent. No email or text goes out.</div>
    {rows?.length === 0 && <div className="muted">No messages yet.</div>}
    {rows?.map(m => <div key={m.id} className="card" data-testid={'outbox-' + m.kind}><b>{m.subject}</b> {m.void && <span className="tag">cancelled</span>}<div>{m.body}</div>
      <div className="muted">{m.kind === 'reminder' ? 'Would go out ' + when(m.send_after) : 'Written ' + when(m.created_at)} · not sent</div></div>)}
  </main></>;
}
