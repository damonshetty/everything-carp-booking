// Shared venue search (web + mobile). Dependency-free: callers pass rpc + fetch.
export type SearchFilters = { mode?: 'all' | 'day_ticket' | 'members_only'; night?: 'yes' | 'no' | 'unknown' | null; bookOnline?: boolean };
export type Hit = { id: number; slug: string; name: string; town: string | null; county: string | null; nation: string | null; postcode: string | null;
  lat: number; lng: number; booking_type: string | null; badge: string | null; badge_label: string | null; day_price: number | null; night_price: number | null;
  night: string; online_url: string | null; url: string | null; rank: number | null; tier: number; distance_km: number | null; matched: string | null; total: number };
export type Where = { lat: number; lng: number; label: string };
const FULL = /^[A-Z]{1,2}[0-9][A-Z0-9]?[0-9][A-Z]{2}$/, OUT = /^[A-Z]{1,2}[0-9][A-Z0-9]?$/;
export const postcodeKind = (q: string): 'full' | 'outward' | null => { const c = q.replace(/\s+/g, '').toUpperCase(); return FULL.test(c) ? 'full' : OUT.test(c) ? 'outward' : null; };
type Fetch = (u: string) => Promise<{ ok: boolean; json(): Promise<any> }>;
export async function geocodePostcode(q: string, f: Fetch): Promise<Where | null> {
  const k = postcodeKind(q); if (!k) return null; const c = q.replace(/\s+/g, '').toUpperCase();
  try { const r = await f(k === 'full' ? `https://api.postcodes.io/postcodes/${c}` : `https://api.postcodes.io/outcodes/${c}`); if (!r.ok) return null;
    const j = (await r.json()).result; return j && j.latitude != null ? { lat: j.latitude, lng: j.longitude, label: k === 'full' ? j.postcode : j.outcode } : null; } catch { return null; }
}
export function searchArgs(q: string, f: SearchFilters, where: Where | null, lim = 50, off = 0) {
  const pc = postcodeKind(q);
  return { q: q.trim() || null, p_lat: where?.lat ?? null, p_lng: where?.lng ?? null, p_radius_km: null,
    p_mode: f.mode || 'all', p_night: f.night || null, p_book_online: !!f.bookOnline, p_lim: lim, p_off: off, _postcode: pc };
}
type Rpc = (fn: string, args: any) => PromiseLike<{ data: any; error: any }>;
export async function searchVenues(rpc: Rpc, q: string, f: SearchFilters, opts: { near?: Where | null; fetch?: Fetch; lim?: number } = {}) {
  const t0 = Date.now(); let where = opts.near || null;
  if (!where && opts.fetch && postcodeKind(q)) where = await geocodePostcode(q, opts.fetch);
  const { _postcode, ...args } = searchArgs(q, f, where, opts.lim);
  const { data, error } = await rpc('search_venues', args); if (error) throw error;
  const hits = (data || []) as Hit[];
  return { hits, total: hits[0]?.total ?? 0, where, didYouMean: hits[0]?.matched?.startsWith('did you mean: ') ? hits[0].matched.slice(14) : null, ms: Date.now() - t0 };
}
// Never ambiguous: each price says what it buys. Both shown when both are listed.
export const priceLabel = (day?: number | null, night?: number | null) => day != null && night != null ? `Day ticket £${day} · Night (24 hours) £${night}`
  : day != null ? `Day ticket £${day}` : night != null ? `From £${night} per night (24 hours)` : 'Price not published';
export const hitPrice = (h: Hit) => priceLabel(h.day_price, h.night_price);
export const hitAction = (h: Hit): 'online' | 'call' => (h.online_url ? 'online' : 'call');
// Grid clustering for map pins (works for any zoom: cell in degrees).
export type Pin = { id: number | string; lat: number; lng: number; [k: string]: any };
export function cluster<T extends Pin>(pins: T[], cellDeg: number) {
  const m = new Map<string, T[]>();
  for (const p of pins) { const k = Math.floor(p.lat / cellDeg) + ':' + Math.floor(p.lng / cellDeg); (m.get(k) || m.set(k, []).get(k)!).push(p); }
  return [...m.values()].map(g => ({ lat: g.reduce((a, p) => a + p.lat, 0) / g.length, lng: g.reduce((a, p) => a + p.lng, 0) / g.length, count: g.length, items: g }));
}
