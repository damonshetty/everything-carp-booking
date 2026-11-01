import { useCallback, useEffect, useState } from 'react'; import { getCache, setCache } from './cache'; import { withTimeout } from './sb'; import { friendlyError } from '@shared';
/** Stale-while-revalidate: show cached data at once, refresh from the network, keep cache if offline. */
export function useCached<T>(key: string | null, fetcher: () => PromiseLike<T>) {
  const [data, setData] = useState<T | null>(null); const [at, setAt] = useState<number | null>(null); const [err, setErr] = useState<string | null>(null); const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => { if (!key) return; setLoading(true); setErr(null);
    try { const d = await withTimeout(fetcher()); setData(d); setAt(Date.now()); setCache(key, d); } catch (e: any) { setErr(friendlyError(e).text); } finally { setLoading(false); } }, [key]);
  useEffect(() => { if (!key) return; let on = true; getCache<T>(key).then(c => { if (on && c) { setData(d => d ?? c.data); setAt(a => a ?? c.at); } }); refresh(); return () => { on = false; }; }, [key]);
  return { data, at, err, loading, refresh };
}
