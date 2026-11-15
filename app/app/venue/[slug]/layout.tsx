// Per-venue title and description (S8). Server-side read of public venue fields with the publishable key only.
// B2: an unknown slug is a real 404 (notFound), not a 200 "Venue" page. A failed lookup (network) is not treated as unknown.
// SEO: noindex,nofollow unless ALLOW_PUBLIC_INDEXING=1 and this slug is in INDEXABLE_VENUE_SLUGS and the venue is bookable.
// Canonical: directory listing while noindex; self (/venue/{slug}) when that slug is opened for indexing.
import { notFound } from 'next/navigation';
import { directoryListingUrl, indexEnvFrom, isIndexablePath, venueCanonical } from '@shared/seo';
async function lookup(slug: string): Promise<{ v: any; known: boolean }> {
  try { const r = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/venues?select=name,town,county,bookable,data&slug=eq.' + encodeURIComponent(slug), { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_KEY! }, next: { revalidate: 300 } });
    if (!r.ok) return { v: null, known: true }; const rows = await r.json(); return { v: rows?.[0] || null, known: Array.isArray(rows) ? rows.length > 0 : true }; } catch { return { v: null, known: true }; }
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; const { v } = await lookup(slug);
  const name = v?.name || 'Venue';
  const env = indexEnvFrom(process.env.ALLOW_PUBLIC_INDEXING, process.env.INDEXABLE_VENUE_SLUGS);
  const indexable = isIndexablePath('/venue/' + slug, '', env, !!v?.bookable);
  const canonical = venueCanonical(indexable, slug, directoryListingUrl(v?.data));
  return {
    title: (name + ' (TEST)').slice(0, 45),
    description: (`${name}${v?.town ? ', ' + v.town : ''}: swims, prices, night fishing and how to book. TEST copy, no real payments.`).slice(0, 150),
    robots: { index: indexable, follow: indexable },
    ...(canonical ? { alternates: { canonical } } : {}),
  };
}
export default async function L({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params; const { known } = await lookup(slug); if (!known) notFound();
  return children;
}
