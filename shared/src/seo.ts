// SEO launch rules (Damon, 6 Nov 2026): the booking app is noindex,nofollow
// by default. Indexing can be opened later, per venue, with ALLOW_PUBLIC_INDEXING=1
// and a slug list in INDEXABLE_VENUE_SLUGS. Off by default. Query-string booking
// URLs and the book/checkout/account flows are never indexable.
// When a slug is opened for indexing it gets a self-canonical; otherwise the
// canonical points at the directory listing (noindex + listing canonical).
export type IndexEnv = { allow: boolean; slugs: string[] };

export const indexEnvFrom = (allow?: string, slugs?: string): IndexEnv => ({
  allow: allow === '1',
  slugs: (slugs || '').split(',').map(s => s.trim()).filter(Boolean),
});

export function isIndexablePath(pathname: string, search: string, env: IndexEnv, bookable: boolean): boolean {
  if (!bookable || !env.allow) return false;
  if (search && search !== '?') return false;
  const m = pathname.match(/^\/venue\/([^/]+)$/);
  if (!m) return false;
  return env.slugs.includes(decodeURIComponent(m[1]));
}

export const robotsTag = (indexable: boolean) => indexable ? 'all' : 'noindex, nofollow';

export function directoryListingUrl(data: unknown): string | null {
  const u = data && typeof data === 'object' && 'url' in (data as object) ? (data as { url?: unknown }).url : null;
  if (typeof u !== 'string') return null;
  try {
    const url = new URL(u);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch { return null; }
}

/** Self-canonical on /venue/{slug} when that slug is opened for indexing; otherwise the directory permalink. */
export function venueCanonical(indexable: boolean, slug: string, listingUrl: string | null): string | null {
  if (indexable && slug) return '/venue/' + slug;
  return listingUrl;
}

export function bookStateFromParams(hash: string, search: string, fallbackArrive: string, fallbackNights = 2) {
  const h = new URLSearchParams((hash || '').replace(/^#/, ''));
  const q = new URLSearchParams((search || '').replace(/^\?/, ''));
  const nights = +(h.get('nights') || q.get('nights') || fallbackNights);
  return {
    arrive: h.get('arrive') || q.get('arrive') || fallbackArrive,
    nights: Number.isFinite(nights) && nights > 0 ? nights : fallbackNights,
    change: h.get('change') || q.get('change') || null,
  };
}

/** True when an href's query string (not the hash) carries calendar or swim state. */
export function hrefHasBookingQuery(href: string): boolean {
  try {
    const u = new URL(href, 'https://example.invalid');
    return ['arrive', 'nights', 'swim', 'change'].some(k => u.searchParams.has(k));
  } catch { return false; }
}
