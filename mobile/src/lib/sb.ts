import type { SupabaseClient } from '@supabase/supabase-js'; import Constants from 'expo-constants';
const extra: any = Constants.expoConfig?.extra || {};
export const TEST_MODE = !!extra.testMode; export const TEST_LOGIN_URL: string = extra.testLoginUrl;
let c: SupabaseClient | null = null; let p: Promise<SupabaseClient> | null = null;
/** The real client, loading supabase-js on first use (kept out of the first-load JS). */
export const sbAsync = (): Promise<SupabaseClient> => c ? Promise.resolve(c) : (p ??= import('./sbClient').then(m => (c = m.make(extra.supabaseUrl, extra.supabaseKey))));
type Step = { get: PropertyKey } | { call: any[] };
// A stand-in that records a query chain (sb().from(..).select(..)...) and replays it on the real client when awaited.
const lazy = (steps: Step[]): any => new Proxy(function () {}, {
  get(_t, k) { if (k !== 'then') return lazy([...steps, { get: k }]);
    return (res: any, rej: any) => sbAsync().then(cl => { let t: any = cl, self: any = null;
      for (const st of steps) { if ('get' in st) { self = t; t = t[st.get]; } else { t = t.apply(self, st.call); self = null; } } return t; }).then(res, rej); },
  apply(_t, _this, a) { return lazy([...steps, { call: a }]); } });
/** Awaitable Supabase calls. For sync APIs (channels, onAuthStateChange) use sbAsync(). */
export const sb = (): SupabaseClient => (c ?? lazy([])) as SupabaseClient;
/** Run a query with a timeout so bad lake signal fails fast with a retry, instead of hanging. */
export async function withTimeout<T>(p: PromiseLike<T>, ms = 8000): Promise<T> {
  let t: any; const to = new Promise<never>((_, rej) => { t = setTimeout(() => rej(new Error('Network timeout')), ms); });
  try { return await Promise.race([Promise.resolve(p), to]); } finally { clearTimeout(t); } }
