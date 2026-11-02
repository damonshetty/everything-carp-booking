// Review MUST fixes: stay times, cancellation date, swim details (EXAMPLE data), map key, dashboard helpers. Dependency-free.
import type { SwimState } from './types'; import { addDays, fmt, parseRange, nightsBetween } from './dates';
// Damon's rule: never show club volunteers' personal names or mobiles. Only a number the venue publishes as a business/booking
// contact (contact_phone_is_business = true) is ever shown; club waters (members only) get "Contact the club through its website".
// Unknown / unflagged = not shown. Bailiff or secretary numbers in venue data are never shown.
export type ContactVenue = { booking_mode?: string | null; public_phone?: string | null; phone_display?: string | null; contact_phone_is_business?: boolean | null; data?: any } | null | undefined;
/** Venue columns the public API allows (phone_display is not readable by anon/anglers; use public_phone). */
export const VENUE_COLS = 'id,slug,name,lat,lng,town,county,nation,postcode,data,status_badge,commercial_first_rank,bookable,deposit_percent,cancel_free_days,cancel_after,booking_mode,is_test,diary_mode,onboarding,claimed_by,contact_phone_is_business,public_phone';
export type PublicContact = { kind: 'phone'; phone: string } | { kind: 'club'; url: string | null } | { kind: 'none' };
export function publicContact(v: ContactVenue): PublicContact {
  if (!v) return { kind: 'none' };
  if (v.booking_mode === 'members_only') { const u = v.data?.url; return { kind: 'club', url: typeof u === 'string' && /^https?:\/\//.test(u) ? u : null }; }
  const ph = v.public_phone ?? (v.contact_phone_is_business === true ? v.phone_display : null); return ph ? { kind: 'phone', phone: ph } : { kind: 'none' };
}
export const CLUB_CONTACT = 'Contact the club through its website';
/** postcode = the venue's own postcode field only (never a secretary's/home or gate address); bailiffPhone = the venue's public business number, if any. */
export type StayInfo = { arriveFrom: string; leaveBy: string; postcode: string | null; bailiffPhone: string | null; rules: string[]; example: boolean };
export function stayInfo(v: ({ postcode?: string | null; data?: any } & NonNullable<ContactVenue>) | null | undefined): StayInfo {
  const d = v?.data || {}; const rules: string[] = Array.isArray(d.rules_list) ? d.rules_list : typeof d.rules === 'string' ? d.rules.replace(/\s*\(example\)\s*/i, '').split(/;\s*/).filter(Boolean) : [];
  return { arriveFrom: d.arrive_from || '12:00', leaveBy: d.leave_by || '11:00', postcode: v?.postcode || null, bailiffPhone: (c => c.kind === 'phone' ? c.phone : null)(publicContact(v)), rules, example: !!(d.example || d.test) };
}
/** "Arrive from 12:00 Sun 26 Oct · Leave by 11:00 Tue 28 Oct" */
export const arriveText = (arrive: string, s: Pick<StayInfo, 'arriveFrom'>) => `Arrive from ${s.arriveFrom} ${fmt(arrive)}`;
export const leaveText = (depart: string, s: Pick<StayInfo, 'leaveBy'>) => `Leave by ${s.leaveBy} ${fmt(depart)}`;
export const stayText = (arrive: string, depart: string, s: StayInfo) => `${arriveText(arrive, s)} · ${leaveText(depart, s)}`;
/** Last day you can cancel for a full refund (arrive minus free days), or null if that's already passed. */
export function freeCancelUntil(arrive: string, freeDays: number, today: string): string | null { const d = addDays(arrive, -Math.max(0, freeDays || 0)); return d >= today ? d : null; }
export const freeCancelText = (arrive: string, freeDays: number, today: string) => { const d = freeCancelUntil(arrive, freeDays, today); return d ? `Free cancellation until 23:59 ${fmt(d)}` : 'Free cancellation period has passed for these dates'; };
/** Status shown on swims: never "Free" (reads like a price). Colour + icon + word, so it isn't colour alone. */
export const STATUS: Record<SwimState, { label: string; icon: string; tone: 'free' | 'held' | 'booked' | 'closed' }> = {
  free: { label: 'Available', icon: '✓', tone: 'free' }, held: { label: 'Held', icon: '⏳', tone: 'held' }, booked: { label: 'Booked', icon: '✕', tone: 'booked' }, checking: { label: 'Checking', icon: '…', tone: 'closed' },
  blocked: { label: 'Closed', icon: '⛔', tone: 'closed' }, closed: { label: 'Closed', icon: '⛔', tone: 'closed' } };
export const MAP_KEY: SwimState[] = ['free', 'held', 'booked', 'closed'];
/** Swim detail sheet. EXAMPLE data generated from the swim name until venues enter their own; always flagged example:true. */
export type SwimDetail = { depth: string; features: string[]; size: string; carPark: string; catches: { date: string; fish: string; weight: string }[]; photo: string | null; example: boolean };
const FEAT = ['Island margin', 'Gravel bar at 40 yds', 'Lily pads to the left', 'Overhanging trees', 'Open water', 'Snags on the far bank', 'Silt bowl', 'Wind-facing bank'];
const FISH = ['Common', 'Mirror', 'Linear', 'Leather', 'Ghostie'];
const hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export function swimDetail(sw: { name: string; capacity?: number; notes?: string | null; data?: any }, today: string): SwimDetail {
  if (sw.data && sw.data.depth) return { ...sw.data, example: !!sw.data.example };
  const h = hash(sw.name); const n = (k: number, m: number) => Math.floor(h / k) % m;
  return { depth: `${3 + n(1, 5)}–${6 + n(7, 6)} ft`, features: [FEAT[n(3, 8)], FEAT[(n(3, 8) + 3) % 8]], size: `${sw.capacity && sw.capacity > 1 ? 'Double' : 'Single'} swim, room for ${sw.capacity || 1} ${(sw.capacity || 1) > 1 ? 'bivvies' : 'bivvy'}`,
    carPark: `${40 + n(11, 20) * 10} m from the car park${n(13, 3) === 0 ? ' (barrow needed)' : ''}`, photo: null, example: true,
    catches: [0, 1, 2].map(i => ({ date: addDays(today, -(3 + i * 6 + n(17 + i, 5))), fish: FISH[n(19 + i, 5)], weight: `${18 + n(23 + i, 17)} lb ${n(29 + i, 16)} oz` })) };
}
/** Venue maps link: real postcode if we have one, else the pin. Never invents an address. */
/** Directions to the venue's own postcode (or its pin). */
export function directionsUrl(postcode: string | null, lat?: number | null, lng?: number | null) {
  const pc = postcode && !/example/i.test(postcode) ? postcode : null; const q = pc || (lat != null && lng != null ? `${lat},${lng}` : null);
  return q ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}` : null; }
export function mapsUrl(name: string, postcode: string | null, lat?: number | null, lng?: number | null) {
  const pc = postcode && !/example/i.test(postcode) ? postcode : null; const q = pc ? `${name}, ${pc}` : lat != null && lng != null ? `${lat},${lng}` : name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`; }
export const telUrl = (phone: string) => 'tel:' + phone.replace(/[^\d+]/g, '');
// ---- Venue dashboard ----
export type DashBooking = { id: string; ref: string; nights: string; status: string; total_pence: number; paid_now_pence: number; checked_in_at?: string | null; customer_name?: string | null; swim_id: string; swims?: { name: string } | null; phone?: string | null };
export const owed = (b: Pick<DashBooking, 'total_pence' | 'paid_now_pence'>) => Math.max(0, b.total_pence - b.paid_now_pence);
export function arrivals(bs: DashBooking[], day: string) { return bs.filter(b => b.status === 'confirmed' && parseRange(b.nights)[0] === day).sort((a, b) => (a.swims?.name || '').localeCompare(b.swims?.name || '', 'en', { numeric: true })); }
export type Cell = 'free' | 'held' | 'booked' | 'blocked';
/** swims × dates grid; a night is taken if any availability row covers it. */
export function calendarGrid(swims: { id: string }[], rows: { swim_id: string; nights: string; state: string; expires_at?: string | null }[], from: string, days: number, now = Date.now()) {
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i)); const g: Record<string, Cell[]> = {};
  for (const s of swims) g[s.id] = dates.map(d => { const hit = rows.filter(r => r.swim_id === s.id && !(r.state === 'held' && r.expires_at && Date.parse(r.expires_at) < now) && (() => { const [a, b] = parseRange(r.nights); return a <= d && d < b; })());
    return hit.some(r => r.state === 'booked') ? 'booked' : hit.some(r => r.state === 'blocked') ? 'blocked' : hit.length ? 'held' : 'free'; });
  return { dates, g };
}
/** Mirrors public.cancel_booking's refund rule so the confirm step can show the refund BEFORE cancelling. Pence. */
export function refundPreview(arrive: string, today: string, freeDays: number, cancelAfter: string, paidNow: number) {
  const days = nightsBetween(today, arrive);
  if (days <= 0) return { amount: 0, text: 'This session has started, so it can no longer be cancelled here.', canCancel: false };
  if (days >= freeDays || cancelAfter === 'full_refund') return { amount: paidNow, text: 'Full refund', canCancel: true };
  if (cancelAfter === 'no_refund') return { amount: 0, text: 'No refund under the venue rules', canCancel: true };
  return { amount: 0, text: 'The venue keeps the deposit', canCancel: true };
}
/** Plain words for the hold timer: when it ends and what happens then. */
export const holdEndText = (expiresAt: string) => { const t = new Date(expiresAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }); return `Held until ${t}, then the swim is released for others to book`; };
