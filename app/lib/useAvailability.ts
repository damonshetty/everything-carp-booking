'use client';
import { useEffect, useState } from 'react'; import { sb } from './sb';
// Loads swim_availability for a venue and keeps it live via Supabase Realtime.
export function useAvailability(venueId?: number) {
  const [rows, setRows] = useState<Record<string, any>>({}); const [live, setLive] = useState(false); const [loaded, setLoaded] = useState(false); // loaded = first read finished; until then no swim may show as Available
  useEffect(() => {
    if (!venueId) return; setLoaded(false);
    const load = () => sb().from('swim_availability').select('*').eq('venue_id', venueId).then(r => { if (r.data) { setRows(Object.fromEntries(r.data.map(x => [x.hold_id, x]))); setLoaded(true); } });
    load();
    const ch = sb().channel(`venue:${venueId}:availability`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'swim_availability', filter: `venue_id=eq.${venueId}` }, (p: any) => {
        setRows(prev => { const n = { ...prev }; if (p.eventType === 'DELETE') delete n[p.old.hold_id]; else n[p.new.hold_id] = p.new; return n; });
      }).subscribe(s => { setLive(s === 'SUBSCRIBED'); if (s === 'SUBSCRIBED') load(); });
    return () => { sb().removeChannel(ch); };
  }, [venueId]);
  return { rows: Object.values(rows), live, loaded };
}
