'use client';
// Unsubscribe page for links in future marketing messages. A button (not a plain GET) so link scanners can't unsubscribe people.
import { useState, Suspense } from 'react'; import { useSearchParams } from 'next/navigation'; import Link from 'next/link'; import { UNSUB_INCOMPLETE } from '@shared/consent';
function U() { const t = useSearchParams().get('t') || ''; const [st, setSt] = useState<'idle' | 'busy' | 'done' | 'err'>('idle');
  async function go() { setSt('busy'); const r = await fetch('/api/unsubscribe?t=' + encodeURIComponent(t), { method: 'POST' }); setSt(r.ok ? 'done' : 'err'); }
  return <><header className="h">Unsubscribe</header><main><div className="card">
    {st === 'done' ? <b data-testid="unsub-done">You're unsubscribed. You won't get news or offers from Everything Carp. Booking messages still come as normal.</b>
      : <><b>Stop news and offers from Everything Carp?</b><div className="muted">This doesn't affect your bookings.</div>{!t && <div className="err" data-testid="unsub-incomplete">{UNSUB_INCOMPLETE}<Link className="btn sec" data-testid="unsub-account" href="/account" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, marginTop: 8 }}>Open Account</Link></div>}
        <button className="btn" data-testid="unsub-btn" disabled={!t || st === 'busy'} onClick={go}>Unsubscribe</button>{st === 'err' && <div className="err">That link didn't work. You can also turn this off in Account.</div>}</>}
  </div></main></>; }
export default function Page() { return <Suspense><U /></Suspense>; }
