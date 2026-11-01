import { Browser, Page, expect } from '@playwright/test';
export async function login(page: Page, who: 'a' | 'b' | 'staff') { await page.goto('/login'); await page.getByTestId('login-' + who).click(); await page.waitForURL(u => !u.pathname.startsWith('/login')); }
export async function userPage(browser: Browser, who: 'a' | 'b' | 'staff') { const ctx = await browser.newContext(); const p = await ctx.newPage(); await login(p, who); return p; }
// random future date in 2027 so repeated runs don't collide
export const rndDate = (y = 2027) => { const d = new Date(Date.UTC(y, 0, 1) + Math.floor(Math.random() * 330) * 864e5); return d.toISOString().slice(0, 10); };
export { expect };
