// Regression: the waitlist entry must be saved on the swim the angler tapped (Expo :8081 and Next :3100).
// Cause found 1 Nov: before the first availability load, every swim rendered as "free". A tile picked in that window
// (by a person or a test) could be a different swim from the one the sheet/waitlist used once the real states arrived.
// Here the first availability read is delayed on purpose, so the window is always there (deterministic).
import { test, expect, Page, Browser } from '@playwright/test'; import fs from 'node:fs'; import path from 'node:path';
import { fileDate, cleanAfter } from './helpers';
cleanAfter(test, 'waitlist-swim-id');
const env = Object.fromEntries(fs.readFileSync(path.join(__dirname, '..', '..', '.env.test'), 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
const N = 'http://localhost:3100', E = 'http://localhost:8081', SLUG = 'example-lakes-test', VENUE = 900001;
const token = async (who: string) => (await (await fetch(N + '/api/test-login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) })).json()).access_token as string;
const rpc = async (t: string, fn: string, args: any) => { const r = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: JSON.stringify(args) }); return [r.status, await r.json().catch(() => null)] as const; };
const dateOff = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
async function setup() {
  // the target is the SECOND swim, so a "first swim" / tile-index mix-up cannot pass by luck
  const swims = await (await fetch(env.SUPABASE_URL + `/rest/v1/swims?venue_id=eq.${VENUE}&is_open=eq.true&select=id,name&order=name`, { headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY } })).json();
  const target = swims[1]; const ta = await token('a'); let arrive = '', st = 0;
  // a date in this file's band can still be taken (e.g. a crashed run): if the hold is refused, try another year in the band
  for (let i = 0; i < 8 && st !== 200; i++) { arrive = fileDate('waitlist-swim-id', i); const depart = new Date(Date.parse(arrive) + 2 * 864e5).toISOString().slice(0, 10);
    [st] = await rpc(ta, 'create_hold', { p_swim_id: target.id, p_arrive: arrive, p_depart: depart }); }
  expect(st).toBe(200); // A holds it -> "Held" for B
  return { target, arrive, tid: target.name.replace(/\W+/g, '-'), tb: await token('b') };
}
async function slowAvailability(p: Page) { await p.route('**/rest/v1/swim_availability*', async r => { await new Promise(x => setTimeout(x, 2500)); await r.continue(); }); }
async function cleanup(tb: string, id?: string) { if (id) await rpc(tb, 'leave_waitlist', { p_id: id }); }

test('Expo: waitlist entry swim_id equals the tapped swim, even while availability is still loading', async ({ browser }) => {
  const { target, arrive, tid, tb } = await setup();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const b = await ctx.newPage();
  await b.goto(E + '/login'); await b.getByTestId('login-b').click(); await b.waitForTimeout(3000); await slowAvailability(b);
  await b.goto(`${E}/book/${SLUG}?arrive=${arrive}&nights=2`);
  // while the first availability read is in flight, no swim may claim to be Available (this failed before the fix)
  await b.getByTestId('swim-' + tid).or(b.getByTestId('checking-availability')).first().waitFor(); expect(await b.locator('[data-testid^="swim-"][data-state="free"]').count()).toBe(0);
  const tile = b.getByTestId('swim-' + tid); await expect(tile).toHaveAttribute('data-state', 'held', { timeout: 15000 });
  await tile.click(); await b.getByTestId('swim-sheet').waitFor(); await expect(b.getByTestId('swim-sheet')).toContainText(target.name.replace(' (TEST)', ''));
  const [resp] = await Promise.all([b.waitForResponse(r => r.url().includes('/rpc/join_waitlist')), b.getByTestId('sheet-waitlist').click()]);
  const req = resp.request().postDataJSON(); const w = await resp.json(); const row = Array.isArray(w) ? w[0] : w;
  try { expect(req.p_swim_id).toBe(target.id); expect(row.swim_id).toBe(target.id); expect(row.nights).toContain(arrive); } finally { await cleanup(tb, row?.id); }
});

test('Next: waitlist entry swim_id equals the tapped swim, even while availability is still loading', async ({ browser }) => {
  const { target, arrive, tid, tb } = await setup();
  const ctx = await browser.newContext(); const b = await ctx.newPage();
  await b.goto(N + '/login'); await b.getByTestId('login-b').click(); await b.waitForURL(u => !u.pathname.startsWith('/login')); await slowAvailability(b);
  await b.goto(`${N}/venue/${SLUG}/book?arrive=${arrive}&nights=2`);
  await b.getByTestId('swim-' + tid).waitFor(); await b.waitForTimeout(500);
  // loading: nothing pickable and no waitlist buttons yet (before the fix every swim was an enabled "Available" button)
  expect(await b.locator('button[data-testid^="swim-"]:not([disabled])').count()).toBe(0);
  await expect(b.getByTestId('state-' + tid)).toHaveText('⏳ Held', { timeout: 15000 });
  const [resp] = await Promise.all([b.waitForResponse(r => r.url().includes('/rpc/join_waitlist')), b.getByTestId('waitlist-join-' + tid).click()]);
  const req = resp.request().postDataJSON(); const w = await resp.json(); const row = Array.isArray(w) ? w[0] : w;
  try { expect(req.p_swim_id).toBe(target.id); expect(row.swim_id).toBe(target.id); await expect(b.getByTestId('waitlist-msg')).toContainText(target.name.replace(' (TEST)', '')); } finally { await cleanup(tb, row?.id); }
});
