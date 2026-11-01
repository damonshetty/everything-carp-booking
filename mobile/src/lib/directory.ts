import { useEffect, useRef, useState } from 'react'; import * as Location from 'expo-location';
import { searchVenues, type Hit, type SearchFilters, type Where } from '@shared'; import { sb, withTimeout } from './sb'; import { getCache, setCache } from './cache';
// Debounced directory search; last good result cached for offline.
export function useDirectory(q: string, f: SearchFilters, near: Where | null) {
  const [hits, setHits] = useState<Hit[]>([]); const [total, setTotal] = useState(0); const [ms, setMs] = useState<number | null>(null); const [dym, setDym] = useState<string | null>(null);
  const [where, setWhere] = useState<Where | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const seq = useRef(0);
  const key = JSON.stringify([q.trim().toLowerCase(), f, near && [near.lat.toFixed(2), near.lng.toFixed(2)]]);
  const run = async (more = false) => { const my = ++seq.current; setBusy(true); setErr('');
    try { const r = await withTimeout(searchVenues((fn, a) => sb().rpc(fn, { ...a, p_off: more ? hits.length : 0 }), q, f, { near, fetch: (u) => fetch(u), lim: 50 }));
      if (my !== seq.current) return; setHits(more ? [...hits, ...r.hits] : r.hits); setTotal(r.total); setMs(r.ms); setDym(r.didYouMean); setWhere(r.where);
      if (!more) setCache('dir:' + key, r); }
    catch { if (my !== seq.current) return; const c = await getCache<any>('dir:' + key); if (c && !more) { setHits(c.data.hits); setTotal(c.data.total); }
      setErr(c ? 'No signal: showing saved results.' : 'No signal for search. Check your connection and retry.'); }
    finally { if (my === seq.current) setBusy(false); } };
  useEffect(() => { const t = setTimeout(() => run(false), q ? 250 : 0); return () => clearTimeout(t); }, [key]);
  return { hits, total, ms, dym, where, err, busy, retry: () => run(false), more: () => hits.length < total && !busy && run(true) };
}
export async function locateMe(): Promise<Where | null> {
  try { const p = await Location.requestForegroundPermissionsAsync(); if (p.status !== 'granted') return null;
    const l = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }); return { lat: l.coords.latitude, lng: l.coords.longitude, label: 'your location' }; } catch { return null; }
}
export type PinRow = { id: number; slug: string; name: string; lat: number; lng: number; is_test: boolean; bookable: boolean; commercial_first_rank: number | null; town: string | null };
// PostgREST caps responses at 1,000 rows, so page in parallel.
export const fetchPins = async () => { const q = (a: number) => sb().from('venues').select('id,slug,name,lat,lng,is_test,bookable,commercial_first_rank,town').not('lat', 'is', null).order('id').range(a, a + 999);
  const rs = await Promise.all([q(0), q(1000), q(2000)]); const e = rs.find(r => r.error); if (e) throw e.error; return rs.flatMap(r => r.data || []) as PinRow[]; };
