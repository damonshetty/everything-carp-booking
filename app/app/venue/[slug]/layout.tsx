// Per-venue title and description (S8). Server-side read of public venue fields with the publishable key only.
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params; let v: any = null;
  try { const r = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/venues?select=name,town,county&slug=eq.' + encodeURIComponent(slug), { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_KEY! }, next: { revalidate: 300 } }); v = (await r.json())?.[0]; } catch {}
  const name = v?.name || 'Venue';
  return { title: (name + ' (TEST)').slice(0, 45), description: (`${name}${v?.town ? ', ' + v.town : ''}: swims, prices, night fishing and how to book. TEST copy, no real payments.`).slice(0, 150) };
}
export default function L({ children }: { children: React.ReactNode }) { return children; }
