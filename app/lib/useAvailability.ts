'use client';
import { useCallback, useEffect, useRef, useState } from 'react'; import { sb } from './sb';
// Loads swim_availability for a venue and keeps it live via Supabase Realtime.
// loaded = first read finished; until then no swim may show as Available.
// error = the first read failed or took over 10 s (S2); retry() tries again. Late replies from an older venue/attempt are ignored (N2).
export const LOAD_TIMEOUT_MS = 10000;
export function useAvailability(venueId?: number) {
  const [rows, setRows] = useState<Record<string, any>>({}); const [live, setLive] = useState(false); const [loaded, setLoaded] = useState(false); const [error, setError] = useState(false);
  const gen = useRef(0); const loadedRef = useRef(false); const loadRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!venueId) return; let off = false; setLoaded(false); loadedRef.current = false; setError(false); setRows({});
    const load = () => { const g = ++gen.current;
      const t = setTimeout(() => { if (!off && g === gen.current && !loadedRef.current) setError(true); }, LOAD_TIMEOUT_MS);
      const fail = () => { clearTimeout(t); if (!off && g === gen.current && !loadedRef.current) setError(true); };
      Promise.resolve(sb().from('swim_availability').select('*').eq('venue_id', venueId)).then(r => {
        if (off || g !== gen.current) return; if (r.error || !r.data) return fail(); clearTimeout(t);
        setRows(Object.fromEntries(r.data.map((x: any) => [x.hold_id, x]))); loadedRef.current = true; setLoaded(true); setError(false); }, fail); };
    loadRef.current = () => { setError(false); load(); };
    load();
    const ch = sb().channel(`venue:${venueId}:availability`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'swim_availability', filter: `venue_id=eq.${venueId}` }, (p: any) => {
        if (off) return; setRows(prev => { const n = { ...prev }; if (p.eventType === 'DELETE') delete n[p.old.hold_id]; else n[p.new.hold_id] = p.new; return n; });
      }).subscribe(s => { if (off) return; setLive(s === 'SUBSCRIBED'); if (s === 'SUBSCRIBED') load(); });
    return () => { off = true; sb().removeChannel(ch); };
  }, [venueId]);
  const retry = useCallback(() => loadRef.current(), []);
  return { rows: Object.values(rows), live, loaded, error, retry };
}
