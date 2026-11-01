import { NextRequest, NextResponse } from 'next/server';
// S2: /admin/* is 404 unless the signed-in user is an admin (checked server-side with the am_i_admin RPC). The data was already protected by RPC checks; this also stops the admin page itself being served.
export const config = { matcher: ['/admin', '/admin/:path*'] };
const notFound = () => new NextResponse('Not found', { status: 404, headers: { 'x-robots-tag': 'noindex' } });
export async function middleware(req: NextRequest) {
  const t = req.cookies.get('ec-at')?.value; if (!t) return notFound();
  try {
    const r = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/rpc/am_i_admin', { method: 'POST', headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_KEY!, authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: '{}', cache: 'no-store' });
    if (r.ok && (await r.json()) === true) { const res = NextResponse.next(); res.headers.set('x-robots-tag', 'noindex'); return res; }
  } catch {}
  return notFound();
}
