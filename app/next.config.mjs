import fs from 'node:fs';
const env = Object.fromEntries(fs.readFileSync(new URL('../.env.test', import.meta.url), 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
// Only the URL and publishable key go to the browser. The test password stays server-side (read in the API route).
// Next is the public web site (test copy). Old Expo web addresses redirect here permanently; shared paths (/venue/:slug, /hold/:id, /bookings, /map, /dashboard, /login) are the same.
const redirects = async () => [
  { source: '/book/:slug', destination: '/venue/:slug/book', permanent: true },
  { source: '/booking/:id', destination: '/bookings/:id', permanent: true },
  { source: '/auth', destination: '/login', permanent: true }];
const headers = async () => [{ source: '/preview/:path*', headers: [{ key: 'x-robots-tag', value: 'noindex, nofollow' }, { key: 'referrer-policy', value: 'no-referrer' }] }];
// ALLOW_PUBLIC_INDEXING is off unless set to 1 in .env.test. INDEXABLE_VENUE_SLUGS is a comma-separated allowlist.
export default { redirects, headers, experimental: { externalDir: true }, env: { NEXT_PUBLIC_SUPABASE_URL: env.SUPABASE_URL, NEXT_PUBLIC_SUPABASE_KEY: env.SUPABASE_PUBLISHABLE_KEY, NEXT_PUBLIC_TEST_MODE: 'on', ALLOW_PUBLIC_INDEXING: env.ALLOW_PUBLIC_INDEXING || '0', INDEXABLE_VENUE_SLUGS: env.INDEXABLE_VENUE_SLUGS || '' } };
