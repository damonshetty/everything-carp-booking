'use client';
// Venue/admin Setup: choose whether the venue's number is shown publicly. Default off. Club waters never show a number.
import { useEffect, useState } from 'react'; import { sb } from '@/lib/sb';
export function PublicNumberToggle({ venueId }: { venueId: number }) {
  const [s, setS] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; setS(null); sb().rpc('venue_contact_settings', { p_venue: venueId }).then(r => { if (!live) return; if (r.error) setErr("Couldn't load your contact settings."); else { setErr(''); setS(r.data); } }); return () => { live = false; }; }, [venueId]);
  async function set(on: boolean) { setBusy(true); const r = await sb().rpc('set_public_booking_number', { p_venue: venueId, p_on: on }); setBusy(false);
    if (r.error) setErr("Couldn't save that. Try again."); else { setErr(''); setS(r.data); } }
  return <div className="card" data-testid="public-number-card"><b>Public booking number</b>
    {err && <div className="err" data-testid="public-number-error">{err}</div>}
    {s && <>{s.phone_display ? <div>Number on file: <b>{s.phone_display}</b></div> : <div className="muted">No number on file.</div>}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 44 }}><input type="checkbox" data-testid="public-number-toggle" checked={!!s.public} disabled={busy || !s.phone_display} onChange={e => set(e.target.checked)} />Show this as our public booking number</label>
      <div className="muted" data-testid="public-number-status">{s.club ? 'Club water: anglers see "Contact the club through its website" instead of any number.' : s.public_phone ? `Anglers see ${s.public_phone} on your listing, booking reminders and arrival info.` : 'Not shown to anglers. Only switch this on for a business or booking line, never a volunteer\'s personal mobile.'}</div></>}
  </div>;
}
