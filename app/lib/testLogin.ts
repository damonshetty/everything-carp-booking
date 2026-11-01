// Test login gate. OFF unless ENABLE_TEST_LOGIN=1 and the runtime NODE_ENV is not production, and only for loopback callers.
// NODE_ENV is read at runtime (bracket access, so the build does not inline 'production'); the test server runs with NODE_ENV=test.
// The caller address comes from server.mjs, which sets x-ec-remote-addr from the socket and deletes any client-sent copy.
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
// A1: the remote-address header is only trusted when it comes with the per-process secret that server.mjs makes at startup
// (EC_SOCKET_STAMP, never written to disk). Under `next start` or `next dev` that secret does not exist, so the route is always 404.
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
export function testLoginAllowed(env: Record<string, string | undefined>, remote: string | null | undefined, stamp?: string | null) {
  const secret = env['EC_SOCKET_STAMP'] || '';
  return env['ENABLE_TEST_LOGIN'] === '1' && env['NODE' + '_ENV'] !== 'production' && secret.length >= 32 && !!stamp && same(stamp, secret) && !!remote && LOOPBACK.has(remote);
}
