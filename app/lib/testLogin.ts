// Test login gate. OFF unless ENABLE_TEST_LOGIN=1 and the runtime NODE_ENV is not production, and only for loopback callers.
// NODE_ENV is read at runtime (bracket access, so the build does not inline 'production'); the test server runs with NODE_ENV=test.
// The caller address comes from server.mjs, which sets x-ec-remote-addr from the socket and deletes any client-sent copy.
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
export function testLoginAllowed(env: Record<string, string | undefined>, remote: string | null | undefined) {
  return env['ENABLE_TEST_LOGIN'] === '1' && env['NODE' + '_ENV'] !== 'production' && !!remote && LOOPBACK.has(remote);
}
