import type { Availability, Swim, SwimState } from './types'; import { overlaps } from './dates';
/** State of each swim for the chosen nights; expired holds count as free even before the cron sweeps them. */
export function swimStates(swims: Pick<Swim, 'id' | 'is_open'>[], rows: Availability[], arrive: string, depart: string, now = Date.now()): Record<string, SwimState> {
  const m: Record<string, SwimState> = {};
  for (const s of swims) { const hit = rows.filter(a => a.swim_id === s.id && overlaps(a.nights, arrive, depart) && !(a.state === 'held' && a.expires_at && Date.parse(a.expires_at) < now));
    m[s.id] = !s.is_open ? 'closed' : hit.some(a => a.state === 'booked') ? 'booked' : hit.some(a => a.state === 'blocked') ? 'blocked' : hit.length ? 'held' : 'free'; }
  return m; }
/** Swims that were free and just became taken: drives the "swim just got taken" alert + haptic. */
export function newlyTaken(prev: Record<string, SwimState>, next: Record<string, SwimState>) { return Object.keys(next).filter(k => prev[k] === 'free' && next[k] !== 'free' && next[k] !== 'closed'); }
export const STATE_LABEL: Record<SwimState, string> = { free: 'Available', held: 'Held', booked: 'Booked', blocked: 'Closed', closed: 'Closed', checking: 'Checking availability' };
/** Friendly, retryable messages for network/DB errors on bad lake signal. */
export function friendlyError(e: { message?: string; code?: string } | null | undefined): { text: string; retry: boolean } {
  const m = e?.message || ''; if (/already held or booked|23P01|exclusion/i.test(m)) return { text: 'Sorry, that swim was just taken by someone else. Pick another swim.', retry: false };
  if (/fetch|network|timeout|Failed to fetch|Network request failed/i.test(m)) return { text: 'No signal right now. Nothing was booked. Tap Retry when you have signal.', retry: true };
  if (/expired/i.test(m)) return { text: 'Your hold ran out. Pick the swim again.', retry: false };
  return { text: m || 'Something went wrong. Nothing was booked.', retry: true }; }
