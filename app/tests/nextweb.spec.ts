// Next as the public web site (test copy): redirects from old Expo web addresses, waitlist journey on Next, 44px targets + contrast on new pages.
import { test, expect } from '@playwright/test'; import path from 'node:path'; import { userPage, rndDate, fileDate, cleanAfter } from './helpers';
cleanAfter(test, 'nextweb');
const SHOT = (n: string) => path.join(__dirname, '..', 'shots', 'onb-' + n + '.png');

test('old Expo web addresses redirect permanently to Next pages', async ({ request }) => {
  for (const [from, to] of [['/book/example-lakes-test?arrive=2027-03-01', '/venue/example-lakes-test/book?arrive=2027-03-01'], ['/booking/abc', '/bookings/abc'], ['/auth', '/login']]) {
    const r = await request.get(from, { maxRedirects: 0 }); expect(r.status()).toBe(308); expect(r.headers()['location']).toBe(to); }
});

test('waitlist on Next: B joins a swim A is holding, sees queue position, leaves', async ({ browser }) => {
  const d = fileDate('nextweb', Math.floor(Math.random() * 9)); const a = await userPage(browser, 'a'); await a.goto(`/venue/example-lakes-test/book?arrive=${d}&nights=1`);
  const free = a.locator('button.swim:not([disabled])').first(); const name = (await free.getAttribute('data-testid'))!.slice(5); await free.click(); await a.getByTestId('hold').click(); await a.waitForURL('**/hold/**');
  const b = await userPage(browser, 'b'); await b.goto(`/venue/example-lakes-test/book?arrive=${d}&nights=1`); await expect(b.getByTestId('state-' + name)).toContainText('Held');
  await b.getByTestId('waitlist-join-' + name).click(); await expect(b.getByTestId('waitlist-msg')).toContainText("You're on the waitlist");
  await b.goto('/bookings'); await expect(b.getByTestId('waitlist-pos').first()).toBeVisible(); await b.screenshot({ path: SHOT('next-waitlist'), fullPage: true });
  const n = await b.getByTestId('waitlist-row').count(); await b.getByTestId('waitlist-leave').first().click(); await expect(b.getByTestId('waitlist-row')).toHaveCount(n - 1);
});

test.setTimeout(150000);
test('new pages: 44px tap targets, black/gold header, no sideways scroll at 390px', async ({ browser }) => {
  const o = await userPage(browser, 'owner');
  for (const url of ['/onboarding', '/dashboard', '/outbox', '/']) { await o.goto(url); await o.waitForTimeout(800);
    const small = await o.locator('main button:visible, main a.btn:visible').evaluateAll(els => els.map(e => [e.textContent?.trim().slice(0, 30), e.getBoundingClientRect().height]).filter(([, h]) => (h as number) < 44));
    expect(small, url).toEqual([]);
    const hdr = await o.locator('header.h').evaluate(e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]); expect(hdr).toEqual(['rgb(13, 13, 13)', 'rgb(242, 182, 50)']);
    expect(await o.evaluate(() => document.documentElement.scrollWidth), url).toBeLessThanOrEqual(390); }
});
