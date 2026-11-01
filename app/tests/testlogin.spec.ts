// M1: test login gate. Off unless ENABLE_TEST_LOGIN=1 and NODE_ENV != production, loopback callers only; servers bind 127.0.0.1.
import { test, expect } from '@playwright/test'; import { testLoginAllowed } from '../lib/testLogin'; import os from 'node:os'; import net from 'node:net'; import { spawn } from 'node:child_process'; import path from 'node:path';
test('gate function', () => {
  const K = 'k'.repeat(64); const on = { ENABLE_TEST_LOGIN: '1', NODE_ENV: 'test', EC_SOCKET_STAMP: K };
  expect(testLoginAllowed(on, '127.0.0.1', K)).toBe(true); expect(testLoginAllowed(on, '::1', K)).toBe(true); expect(testLoginAllowed(on, '::ffff:127.0.0.1', K)).toBe(true);
  expect(testLoginAllowed(on, '172.30.0.2', K)).toBe(false); expect(testLoginAllowed(on, '', K)).toBe(false); expect(testLoginAllowed(on, null, K)).toBe(false);
  expect(testLoginAllowed(on, '127.0.0.1')).toBe(false); expect(testLoginAllowed(on, '127.0.0.1', 'x'.repeat(64))).toBe(false); // missing / wrong stamp
  expect(testLoginAllowed({ ENABLE_TEST_LOGIN: '1', NODE_ENV: 'test' }, '127.0.0.1', '')).toBe(false); // no server.mjs secret (next start / next dev)
  expect(testLoginAllowed({ NODE_ENV: 'test', EC_SOCKET_STAMP: K }, '127.0.0.1', K)).toBe(false); expect(testLoginAllowed({ ENABLE_TEST_LOGIN: 'true', NODE_ENV: 'test', EC_SOCKET_STAMP: K }, '127.0.0.1', K)).toBe(false);
  expect(testLoginAllowed({ ENABLE_TEST_LOGIN: '1', NODE_ENV: 'production', EC_SOCKET_STAMP: K }, '127.0.0.1', K)).toBe(false);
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
test('A1: plain `next start` with the flag on refuses a forged caller-address header (404)', async () => {
  test.setTimeout(60000); const port = 3197;
  const p = spawn(path.join(__dirname, '..', 'node_modules', '.bin', 'next'), ['start', '-H', '127.0.0.1', '-p', String(port)], { cwd: path.join(__dirname, '..'), env: { ...process.env, ENABLE_TEST_LOGIN: '1', NODE_ENV: 'test', EC_SOCKET_STAMP: '' }, stdio: 'ignore' });
  try {
    let up = false; for (let i = 0; i < 60 && !up; i++) { await new Promise(r => setTimeout(r, 500)); up = await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false); }
    expect(up).toBe(true);
    for (const h of [{ 'x-ec-remote-addr': '127.0.0.1' }, { 'x-ec-remote-addr': '127.0.0.1', 'x-ec-socket-stamp': 'f'.repeat(64) }]) {
      const r = await fetch(`http://127.0.0.1:${port}/api/test-login`, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify({ who: 'nobody' }) });
      expect(r.status, JSON.stringify(h)).toBe(404); }
  } finally { p.kill('SIGTERM'); }
});
test('A1: server.mjs replaces a client-sent stamp with its own (a forged stamp cannot be the secret)', async ({ request }) => {
  const r = await request.post('/api/test-login', { data: { who: 'nobody' }, headers: { 'x-ec-socket-stamp': 'f'.repeat(64), 'x-ec-remote-addr': '127.0.0.1' } });
  expect(r.status()).toBe(400); // the real server overwrote both headers, so it reached the handler ("unknown test user"); no tokens for 'nobody'
});
