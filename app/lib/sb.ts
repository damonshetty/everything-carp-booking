'use client';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
let c: SupabaseClient | null = null;
// The access token is mirrored into a same-site cookie only so middleware.ts can refuse /admin/* to non-admins on the server (S2).
const mirror = (t?: string) => { if (typeof document !== 'undefined') document.cookie = 'ec-at=' + (t || '') + '; path=/; SameSite=Lax' + (t ? '; max-age=3600' : '; max-age=0'); };
export const sb = () => { if (!c) { c = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_KEY!); c.auth.onAuthStateChange((_e, s) => mirror(s?.access_token)); } return c; };
export const gbp = (p: number | null | undefined) => p == null ? 'Price not published' : '£' + (p / 100).toFixed(p % 100 ? 2 : 0);
export const parseRange = (r: string): [string, string] => { const m = r.match(/[\[(]([\d-]+),([\d-]+)[\])]/)!; return [m[1], m[2]]; };
export const overlaps = (r: string, a: string, d: string) => { const [x, y] = parseRange(r); return x < d && a < y; };
export const nightsBetween = (a: string, d: string) => Math.round((Date.parse(d) - Date.parse(a)) / 864e5);
export const addDays = (s: string, n: number) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10);
export const fmt = (s: string) => new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
