'use client';
// Tokenised preview of a TEST venue's prefilled booking page. No sign-up needed; noindex; test venues only (checked in the database).
import { useEffect, useState } from 'react'; import { useParams } from 'next/navigation'; import { sb, gbp } from '@/lib/sb'; import { policyPreview } from '@/lib/venueCopy';
export default function Preview() {
  const { token } = useParams<{ token: string }>(); const [p, setP] = useState<any>(undefined);
  useEffect(() => { sb().rpc('venue_preview', { p_token: token }).then(r => setP(r.error ? { ok: false } : r.data)); }, [token]);
  if (p === undefined) return <main>Loading…</main>;
  if (!p.ok) return <><header className="h">Preview</header><main><div className="card" data-testid="preview-invalid">This preview link has expired or isn't valid.</div></main></>;
  const d = p.draft || {}; const pr = d.prices || {}; const dep = d.deposit_percent ?? p.deposit_percent;
  return <><header className="h">{String(p.name).replace(/\s*\(TEST[^)]*\)/, '')}</header><main>
    <div className="card stub" data-testid="preview-note">Preview only: this is how your booking page could look, using the details we prepared. It isn't public and nobody can book from it.</div>
    <div className="card" data-testid="preview-page"><b>{p.name}</b><div className="muted">{[p.town, p.county].filter(Boolean).join(', ')}</div>
      <div>{pr.night ? `Night ${gbp(pr.night)}` : 'Night price not published'}{pr.day ? ` · Day ${gbp(pr.day)}` : ''}{dep ? ` · ${dep}% deposit online` : ''}</div>
      {(d.lakes || []).map((l: any, i: number) => <div key={i} data-testid="preview-lake"><b>{l.name}</b>: {(l.swims || []).join(', ')}</div>)}
      <div className="muted" data-testid="preview-policy">Cancellation: {p.cancel_after ? policyPreview(p.cancel_free_days ?? 0, p.cancel_after, dep) : 'to be chosen by the venue'}</div>
      <button className="btn" disabled data-testid="preview-book">Book a swim (preview)</button></div>
  </main></>;
}
