import { Browser, Page, expect } from '@playwright/test';
export async function login(page: Page, who: 'a' | 'b' | 'staff' | 'admin' | 'owner') { await page.goto('/login'); await page.getByTestId('login-' + who).click(); await page.waitForURL(u => !u.pathname.startsWith('/login')); }
export async function userPage(browser: Browser, who: 'a' | 'b' | 'staff' | 'admin' | 'owner') { const ctx = await browser.newContext(); const p = await ctx.newPage(); await login(p, who); return p; }
// random future date in 2027 so repeated runs don't collide
export const rndDate = (y = 2027) => { const d = new Date(Date.UTC(y, 0, 1) + Math.floor(Math.random() * 330) * 864e5); return d.toISOString().slice(0, 10); };
export { expect };

// A date guaranteed clear for one swim: read the live dashboard calendar (swim_availability) and pick the first free night pair in that month.
export async function clearDate(page: Page, swimLabel: string | RegExp, month: string, nights = 1) {
  const opt = page.getByTestId('cal-swim').locator('option', { hasText: swimLabel }).first(); await page.getByTestId('cal-swim').selectOption(await opt.getAttribute('value') as string);
  await page.getByTestId('cal-month').fill(month); await page.waitForTimeout(500);
  const free = await page.locator('[data-testid^="day-"]').evaluateAll((els: any[]) => els.map(e => [e.getAttribute('data-testid').slice(4), e.getAttribute('data-state')]));
  for (let i = 0; i + nights <= free.length; i++) if (free.slice(i, i + nights).every(([, st]) => st === 'free')) return free[i][0] as string;
  throw new Error('no clear date in ' + month);
}
