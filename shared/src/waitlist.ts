// Plain-English waitlist copy, shared by the app and tests.
export const WAITLIST_HOW = 'How it works: if your swim frees up, we offer it in the order people joined. The angler at the front gets 30 minutes to hold it before it passes to the next person.';
const mins = (ms: number) => Math.max(0, Math.round(ms / 60000));
export function offerLeftText(expiresAt: string, now = Date.now()) { const m = mins(new Date(expiresAt).getTime() - now); return m <= 0 ? 'Your turn is ending now.' : `Yours for ${m} more min.`; }
export function freedAgoText(freedAt: string, now = Date.now()) { const m = mins(now - new Date(freedAt).getTime()); return m < 1 ? 'Freed just now' : m < 60 ? `Freed ${m} min ago` : `Freed ${Math.floor(m / 60)} h ${m % 60} min ago`; }
export const queueText = (pos: number) => pos <= 1 ? "You're first in the queue. We'll offer it to you the moment it frees up." : `You're number ${pos} in the queue.`;
export function waitMissText(reason?: string) {
  return reason === 'venue_closed' ? VENUE_CLOSED_TEXT : reason === 'taken' ? "Someone else got there first. You're still on the list." : reason === 'expired' ? 'Your 30 minutes ran out, so it went to the next angler.' : "It's not your turn yet. We'll show it here when it is.";
}

export const VENUE_CLOSED_TEXT = "The venue has closed these dates, so your turn was cancelled. You're still on the list.";
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Nights as "19–21 May" (or "30 May–1 Jun"); depart is the morning you leave. */
export const nightsText = (arrive: string, depart: string) => { const a = new Date(arrive + 'T12:00:00Z'), d = new Date(depart + 'T12:00:00Z');
  return a.getUTCMonth() === d.getUTCMonth() ? `${a.getUTCDate()}–${d.getUTCDate()} ${MON[d.getUTCMonth()]}` : `${a.getUTCDate()} ${MON[a.getUTCMonth()]}–${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
export const venueClosedText = (arrive?: string, depart?: string) => arrive && depart ? `The venue has closed these dates (${nightsText(arrive, depart)}), so your turn was cancelled. You're still on the list.` : VENUE_CLOSED_TEXT;
