'use client';
import { useEffect, useRef, useState } from 'react'; import { searchVenues, type Hit, type SearchFilters, type Where } from '@shared'; import { sb } from './sb';
export function useDirectory(q: string, f: SearchFilters, near: Where | null) {
  const [hits, setHits] = useState<Hit[]>([]); const [total, setTotal] = useState(0); const [ms, setMs] = useState<number | null>(null); const [dym, setDym] = useState<string | null>(null);
  const [where, setWhere] = useState<Where | null>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(true); const seq = useRef(0);
  const key = JSON.stringify([q.trim().toLowerCase(), f, near && [near.lat, near.lng]]);
  const run = async (more = false) => { const my = ++seq.current; setBusy(true); setErr('');
    try { const r = await searchVenues((fn, a) => sb().rpc(fn, { ...a, p_off: more ? hits.length : 0 }), q, f, { near, fetch: (u) => fetch(u), lim: 50 }); if (my !== seq.current) return;
      setHits(more ? [...hits, ...r.hits] : r.hits); setTotal(r.total); setMs(r.ms); setDym(r.didYouMean); setWhere(r.where); }
    catch { if (my === seq.current) setErr('Search failed. Check your connection and retry.'); } finally { if (my === seq.current) setBusy(false); } };
  useEffect(() => { const t = setTimeout(() => run(false), q ? 250 : 0); return () => clearTimeout(t); }, [key]);
  return { hits, total, ms, dym, where, err, busy, retry: () => run(false), more: () => run(true) };
}
