import { Browser, Page, expect } from '@playwright/test';
export async function login(page: Page, who: 'a' | 'b' | 'staff' | 'admin' | 'owner') { await page.goto('/login'); await page.getByTestId('login-' + who).click(); await page.waitForURL(u => !u.pathname.startsWith('/login')); }
export async function userPage(browser: Browser, who: 'a' | 'b' | 'staff' | 'admin' | 'owner') { const ctx = await browser.newContext(); const p = await ctx.newPage(); await login(p, who); return p; }
// random future date in 2027 so repeated runs don't collide
export const rndDate = (y = 2027) => { const d = new Date(Date.UTC(y, 0, 1) + Math.floor(Math.random() * 330) * 864e5); return d.toISOString().slice(0, 10); };
export { expect };

// Each spec file gets its own non-overlapping 9-year date band (from 2040), so files never compete for the same nights.
// Inside a band, `sub` (0-8) gives a test its own year. Bookings/holds made in a band are cleaned up after the file runs.
const BANDS = ['booking', 'consent', 'cyc', 'import-shots', 'import', 'nextweb', 'onb', 'shots', 'waitlist-swim-id', 'nov1-ui', 'availability-load', 'builder', 'r3'] as const;
export type Band = typeof BANDS[number];
const bandYear = (file: Band) => 2040 + BANDS.indexOf(file) * 9;
export const fileDate = (file: Band, sub = 0) => rndDate(bandYear(file) + (sub % 9));
import fs from 'node:fs'; import path from 'node:path';
export const env: Record<string, string> = Object.fromEntries(fs.readFileSync(path.join(__dirname, '..', '..', '.env.test'), 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
export async function cleanupBand(file: Band) { return cleanupRange(`${bandYear(file)}-01-01`, `${bandYear(file) + 9}-01-01`); }
// Returns failures; logs counts per account. Callers decide whether a failure should fail the run.
export async function cleanupRange(from: string, to: string): Promise<string[]> {
  const failures: string[] = [];
  for (const who of ['a', 'b', 'staff', 'admin', 'owner']) {
    try { const t = (await (await fetch('http://localhost:3100/api/test-login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) })).json()).access_token;
      const r = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/test_cleanup_range', { method: 'POST', headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: 'Bearer ' + t, 'content-type': 'application/json' },
        body: JSON.stringify({ p_from: from, p_to: to }) });
      const body = await r.json().catch(() => null);
      if (r.status !== 200) failures.push(`${who}: HTTP ${r.status} ${body?.message ?? ''}`);
      else console.log(`[cleanup ${from}..${to}] ${who}: ${body.bookings_cancelled} bookings, ${body.holds_released} holds, ${body.waitlist_left} waitlist`);
    } catch (e: any) { failures.push(`${who}: ${e?.message ?? e}`); }
  }
  if (failures.length) console.error(`[cleanup ${from}..${to}] FAILED: ` + failures.join('; '));
  return failures;
}
export const cleanAfter = (t: { afterAll: (fn: () => Promise<void>) => void }, file: Band) => t.afterAll(async () => { const f = await cleanupBand(file); if (f.length) throw new Error('test clean-up failed: ' + f.join('; ')); });

// A date guaranteed clear for one swim: read the live dashboard calendar (swim_availability) and pick the first free night pair in that month.
export async function clearDate(page: Page, swimLabel: string | RegExp, month: string, nights = 1) {
  const opt = page.getByTestId('cal-swim').locator('option', { hasText: swimLabel }).first(); await page.getByTestId('cal-swim').selectOption(await opt.getAttribute('value') as string);
  await page.getByTestId('cal-month').fill(month); await page.waitForTimeout(500);
  const free = await page.locator('[data-testid^="day-"]').evaluateAll((els: any[]) => els.map(e => [e.getAttribute('data-testid').slice(4), e.getAttribute('data-state')]));
  for (let i = 0; i + nights <= free.length; i++) if (free.slice(i, i + nights).every(([, st]) => st === 'free')) return free[i][0] as string;
  throw new Error('no clear date in ' + month);
}
