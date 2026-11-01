// M1: test login gate. Off unless ENABLE_TEST_LOGIN=1 and NODE_ENV != production, loopback callers only; servers bind 127.0.0.1.
import { test, expect } from '@playwright/test'; import { testLoginAllowed } from '../lib/testLogin'; import os from 'node:os'; import net from 'node:net';
test('gate function', () => {
  const on = { ENABLE_TEST_LOGIN: '1', NODE_ENV: 'test' };
  expect(testLoginAllowed(on, '127.0.0.1')).toBe(true); expect(testLoginAllowed(on, '::1')).toBe(true); expect(testLoginAllowed(on, '::ffff:127.0.0.1')).toBe(true);
  expect(testLoginAllowed(on, '172.30.0.2')).toBe(false); expect(testLoginAllowed(on, '')).toBe(false); expect(testLoginAllowed(on, null)).toBe(false);
  expect(testLoginAllowed({ NODE_ENV: 'test' }, '127.0.0.1')).toBe(false); expect(testLoginAllowed({ ENABLE_TEST_LOGIN: 'true', NODE_ENV: 'test' }, '127.0.0.1')).toBe(false);
  expect(testLoginAllowed({ ENABLE_TEST_LOGIN: '1', NODE_ENV: 'production' }, '127.0.0.1')).toBe(false);
});
test('servers are not reachable on the box network address', async () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i!.address);
  for (const ip of ips) for (const port of [3100, 8081, 8090]) {
    const ok = await new Promise<boolean>(r => { const s = net.connect({ host: ip, port, timeout: 1500 }, () => { s.destroy(); r(true); }); s.on('error', () => r(false)); s.on('timeout', () => { s.destroy(); r(false); }); });
    expect(ok, `${ip}:${port}`).toBe(false); }
});
test('a client-sent x-ec-remote-addr header is replaced by the real socket address', async ({ request }) => {
  const r = await request.post('/api/test-login', { data: { who: 'nobody' }, headers: { 'x-ec-remote-addr': '203.0.113.9', host: 'localhost' } });
  expect(r.status()).toBe(400); // reached the handler as loopback ("unknown test user"), so the spoofed value was not used to decide
});
