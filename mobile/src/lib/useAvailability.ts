import { useEffect, useRef, useState } from 'react'; import { AppState } from 'react-native'; import { sb, sbAsync } from './sb'; import type { Availability } from '@shared';
/** swim_availability for one venue, kept live with Realtime; reloads on reconnect and when the app returns to the foreground. */
export function useAvailability(venueId?: number) {
  const [rows, setRows] = useState<Record<string, Availability>>({}); const [live, setLive] = useState(false); const [loaded, setLoaded] = useState(false); const t0 = useRef(0); const [loadMs, setLoadMs] = useState<number | null>(null);
  useEffect(() => { if (!venueId) return; setLoaded(false);
    const load = () => { t0.current = Date.now(); sb().from('swim_availability').select('*').eq('venue_id', venueId).then(r => { if (r.data) { setRows(Object.fromEntries(r.data.map((x: any) => [x.hold_id, x]))); setLoadMs(Date.now() - t0.current); setLoaded(true); } }); };
    load();
    let off = false, ch: any = null;
    sbAsync().then(c => { if (off) return; ch = c.channel(`venue:${venueId}:availability:m`).on('postgres_changes' as any, { event: '*', schema: 'public', table: 'swim_availability', filter: `venue_id=eq.${venueId}` }, (p: any) => {
      setRows(prev => { const n = { ...prev }; if (p.eventType === 'DELETE') delete n[p.old.hold_id]; else n[p.new.hold_id] = p.new; return n; }); })
      .subscribe(s => { setLive(s === 'SUBSCRIBED'); if (s === 'SUBSCRIBED') load(); }); });
    const app = AppState.addEventListener('change', s => s === 'active' && load());
    return () => { off = true; if (ch) sbAsync().then(c => c.removeChannel(ch)); app.remove(); }; }, [venueId]);
  return { rows: Object.values(rows), live, loadMs, loaded };
}
