import { NextRequest, NextResponse } from 'next/server';
import { indexEnvFrom, isIndexablePath, robotsTag } from '@shared/seo';
// Admin pages 404 unless the signed-in user is an admin. All responses also get
// X-Robots-Tag: noindex, nofollow unless later indexing is turned on for a clean
// /venue/{slug} URL listed in INDEXABLE_VENUE_SLUGS (ALLOW_PUBLIC_INDEXING=1).
export const config = { matcher: ['/((?!_next/static|_next/image|brand/).*)'] };
const notFound = () => new NextResponse('Not found', { status: 404, headers: { 'x-robots-tag': 'noindex, nofollow' } });
function withRobots(res: NextResponse, req: NextRequest) {
  const env = indexEnvFrom(process.env.ALLOW_PUBLIC_INDEXING, process.env.INDEXABLE_VENUE_SLUGS);
  res.headers.set('x-robots-tag', robotsTag(isIndexablePath(req.nextUrl.pathname, req.nextUrl.search, env)));
  return res;
}
export async function middleware(req: NextRequest) {
  const isAdmin = req.nextUrl.pathname === '/admin' || req.nextUrl.pathname.startsWith('/admin/');
  if (isAdmin) {
    const t = req.cookies.get('ec-at')?.value; if (!t) return notFound();
    try {
      const r = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + '/rest/v1/rpc/am_i_admin', { method: 'POST', headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_KEY!, authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: '{}', cache: 'no-store' });
      if (r.ok && (await r.json()) === true) return withRobots(NextResponse.next(), req);
    } catch {}
    return notFound();
  }
  return withRobots(NextResponse.next(), req);
}
