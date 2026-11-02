// Damon 1 Nov: optional, UNTICKED marketing opt-in at booking (Next :3100 + Expo :8081), withdraw in Account, tokenised unsubscribe page. Nothing is sent.
import { test, expect, Page } from '@playwright/test'; import { login, fileDate, cleanAfter } from './helpers';
cleanAfter(test, 'consent');
const N = 'http://localhost:3100', E = 'http://localhost:8081';
const mob = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const future = () => fileDate('consent', Math.floor(Math.random() * 9));
async function nextAccountOff(p: Page) { await p.goto(N + '/account'); const c = p.getByTestId('account-marketing-checkbox'); await expect(c).toBeEnabled({ timeout: 15000 }); if (await c.isChecked()) { await c.uncheck(); await expect(c).toBeEnabled(); } await expect(c).not.toBeChecked(); }

test('Next: checkbox off by default, ticking stores consent, Account untick withdraws', async ({ browser }) => {
  test.setTimeout(120000); const p = await (await browser.newContext(mob)).newPage(); await login(p, 'a'); await nextAccountOff(p);
  await p.goto(N + `/venue/example-lakes-test/book?arrive=${future()}&nights=1`); await p.getByTestId('live').filter({ hasText: 'Live' }).waitFor();
  await p.locator('button.swim[data-testid^="swim-"]:not([disabled])').first().click(); await p.getByTestId('hold').click(); await p.waitForURL(/\/hold\//);
  const cb = p.getByTestId('marketing-checkbox'); await expect(cb).not.toBeChecked(); await expect(p.getByTestId('marketing-optin')).toContainText('Send me news and offers from Everything Carp'); await expect(p.getByTestId('marketing-optin')).toContainText('unsubscribe any time');
  expect((await p.getByTestId('marketing-optin').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await p.getByTestId('marketing-optin').scrollIntoViewIfNeeded(); await p.screenshot({ path: 'shots/consent-01-next-unticked.png' });
  await p.getByTestId('marketing-optin').click(); await expect(cb).toBeChecked(); await p.screenshot({ path: 'shots/consent-02-next-ticked.png' });
  await p.getByTestId('test-confirm').click(); await p.waitForURL(/\/bookings\//);
  await p.goto(N + '/account'); const ac = p.getByTestId('account-marketing-checkbox'); await expect(ac).toBeChecked({ timeout: 15000 }); await p.screenshot({ path: 'shots/consent-03-next-account.png', fullPage: true });
  await ac.uncheck(); await expect(ac).toBeEnabled(); await p.reload(); await expect(p.getByTestId('account-marketing-checkbox')).toBeEnabled({ timeout: 15000 }); await expect(p.getByTestId('account-marketing-checkbox')).not.toBeChecked();
});

test('Next: booking without ticking stores no opt-in', async ({ browser }) => {
  test.setTimeout(120000); const p = await (await browser.newContext(mob)).newPage(); await login(p, 'a'); await nextAccountOff(p);
  await p.goto(N + `/venue/example-lakes-test/book?arrive=${future()}&nights=1`); await p.getByTestId('live').filter({ hasText: 'Live' }).waitFor();
  await p.locator('button.swim[data-testid^="swim-"]:not([disabled])').first().click(); await p.getByTestId('hold').click(); await p.waitForURL(/\/hold\//);
  await p.getByTestId('test-confirm').click(); await p.waitForURL(/\/bookings\//);
  await p.goto(N + '/account'); await expect(p.getByTestId('account-marketing-checkbox')).toBeEnabled({ timeout: 15000 }); await expect(p.getByTestId('account-marketing-checkbox')).not.toBeChecked();
});

test('Expo app: checkbox off by default, ticking stores consent, Account switch withdraws', async ({ browser }) => {
  test.setTimeout(150000); const p = await (await browser.newContext(mob)).newPage(); p.setDefaultTimeout(20000);
  await p.goto(E + '/login'); await p.getByTestId('login-b').click(); await p.waitForTimeout(3000);
  const sw = () => p.getByTestId('account-marketing').locator('input');
  await p.goto(E + '/account'); await p.getByTestId('account-marketing').waitFor(); await expect(sw()).toBeEnabled(); if (await sw().isChecked()) { await sw().click(); await expect(sw()).not.toBeChecked(); }
  await p.goto(E + '/'); await p.locator('[data-testid^="venue-"]', { hasText: 'Book online' }).first().click(); await p.getByTestId('book-now').click(); await p.getByTestId('live').waitFor({ timeout: 15000 });
  await p.goto(p.url().split('?')[0] + `?arrive=${future()}&nights=1`); await p.getByTestId('live').waitFor(); await expect(p.getByTestId('checking-availability')).toHaveCount(0, { timeout: 15000 });
  await p.locator('[data-testid^="swim-"][data-state="free"]').first().click(); await p.getByTestId('sheet-hold').click(); await p.getByTestId('countdown').waitFor({ timeout: 15000 });
  const o = p.getByTestId('marketing-optin'); await expect(o).toHaveAttribute('aria-checked', 'false'); await expect(o).toContainText('Send me news and offers from Everything Carp');
  expect((await o.boundingBox())!.height).toBeGreaterThanOrEqual(44); await o.scrollIntoViewIfNeeded(); await p.screenshot({ path: '../mobile/shots/consent-01-app-unticked.png' });
  await o.click(); await expect(o).toHaveAttribute('aria-checked', 'true'); await p.screenshot({ path: '../mobile/shots/consent-02-app-ticked.png' });
  await p.getByTestId('test-confirm').click(); await p.getByTestId('confirmed').waitFor({ timeout: 15000 });
  await p.goto(E + '/account'); await p.getByTestId('account-marketing').waitFor(); await expect(sw()).toBeChecked({ timeout: 15000 }); await p.screenshot({ path: '../mobile/shots/consent-03-app-account.png', fullPage: true });
  await Promise.all([p.waitForResponse(r => r.url().includes('/rpc/set_marketing_consent') && r.ok()), sw().click()]); await expect(sw()).not.toBeChecked(); await p.reload(); await p.getByTestId('account-marketing').waitFor(); await p.waitForTimeout(2000); await expect(sw()).not.toBeChecked();
});

test('Unsubscribe page: needs a button press, never says whether a token exists', async ({ browser }) => {
  const p = await (await browser.newContext(mob)).newPage();
  await p.goto(N + '/unsubscribe'); await expect(p.getByTestId('unsub-btn')).toBeDisabled();
  await p.goto(N + '/unsubscribe?t=00000000-0000-4000-8000-000000000000'); await p.screenshot({ path: 'shots/consent-04-unsubscribe.png' }); await p.getByTestId('unsub-btn').click(); await expect(p.getByTestId('unsub-done')).toBeVisible();
  const bad = await p.request.post(N + '/api/unsubscribe?t=not-a-token'); expect(bad.status()).toBe(400);
  const get = await p.request.get(N + '/api/unsubscribe?t=00000000-0000-4000-8000-000000000000'); expect(get.status()).toBe(405);
});

// Review 5f43ced S2/S6/N3: failures are shown, never silent.
test('Next S2: if saving the news choice fails, the ticket says so and points to Account', async ({ browser }) => {
  test.setTimeout(120000); const p = await (await browser.newContext(mob)).newPage(); await login(p, 'a');
  await p.route('**/rest/v1/rpc/set_marketing_consent', r => r.fulfill({ status: 500, body: '{"message":"test failure"}', contentType: 'application/json' }));
  await p.goto(N + `/venue/example-lakes-test/book?arrive=${future()}&nights=1`); await p.getByTestId('live').filter({ hasText: 'Live' }).waitFor();
  await p.locator('button.swim[data-testid^="swim-"]:not([disabled])').first().click(); await p.getByTestId('hold').click(); await p.waitForURL(/\/hold\//);
  await expect(p.getByTestId('marketing-optin')).toContainText('by email'); await p.getByTestId('marketing-optin').click(); await p.getByTestId('test-confirm').click(); await p.waitForURL(/news=failed/);
  await expect(p.getByTestId('news-failed')).toContainText("Couldn't save your news choice. You can set it in Account."); await p.screenshot({ path: 'shots/consent-05-next-save-failed.png' }); expect((await p.getByTestId('news-failed-account').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await p.goto(N + '/account'); await expect(p.getByTestId('account-marketing-checkbox')).toBeEnabled({ timeout: 15000 }); await p.getByTestId('account-marketing-checkbox').click();
  await expect(p.getByTestId('account-marketing-error')).toContainText("Couldn't save that"); await expect(p.getByTestId('account-marketing-checkbox')).not.toBeChecked();
});
test('Expo S2 + S6: save failure after booking is shown with an Account button; Account switch failure shows a message', async ({ browser }) => {
  test.setTimeout(150000); const p = await (await browser.newContext(mob)).newPage(); p.setDefaultTimeout(20000);
  await p.goto(E + '/login'); await p.getByTestId('login-b').click(); await p.waitForTimeout(3000);
  await p.route('**/rest/v1/rpc/set_marketing_consent', r => r.fulfill({ status: 500, body: '{"message":"test failure"}', contentType: 'application/json' }));
  await p.goto(E + '/'); await p.locator('[data-testid^="venue-"]', { hasText: 'Book online' }).first().click(); await p.getByTestId('book-now').click(); await p.getByTestId('live').waitFor({ timeout: 15000 });
  await p.goto(p.url().split('?')[0] + `?arrive=${future()}&nights=1`); await p.getByTestId('live').waitFor(); await expect(p.getByTestId('checking-availability')).toHaveCount(0, { timeout: 15000 });
  await p.locator('[data-testid^="swim-"][data-state="free"]').first().click(); await p.getByTestId('sheet-hold').click(); await p.getByTestId('countdown').waitFor({ timeout: 15000 });
  await p.getByTestId('marketing-optin').click(); await p.getByTestId('test-confirm').click(); await p.getByTestId('confirmed').waitFor({ timeout: 15000 });
  await expect(p.getByTestId('news-failed')).toContainText("Couldn't save your news choice"); await p.getByTestId('news-failed').scrollIntoViewIfNeeded(); await p.screenshot({ path: '../mobile/shots/consent-04-app-save-failed.png' });
  await p.getByTestId('news-failed-account').click(); await p.getByTestId('account-marketing').waitFor(); const sw = p.getByTestId('account-marketing').locator('input'); await expect(sw).toBeEnabled();
  const before = await sw.isChecked(); await sw.click(); await expect(p.getByTestId('account-marketing-error')).toContainText("Couldn't save that");
  expect(await sw.isChecked()).toBe(before); await p.screenshot({ path: '../mobile/shots/consent-05-app-account-error.png' });
});
test('Unsubscribe N3: missing token explains what to do', async ({ page }) => {
  await page.goto(N + '/unsubscribe'); await expect(page.getByTestId('unsub-incomplete')).toContainText('This link is incomplete. Turn off news in Account.'); await page.screenshot({ path: 'shots/consent-06-unsub-incomplete.png' });
});

test('Admin S2: retention alerts section on the admin page (internal, never sent)', async ({ page }) => {
  await login(page, 'admin'); await page.goto(N + '/admin/setup'); await expect(page.getByTestId('ops-alerts')).toContainText('System alerts (internal, never sent)', { timeout: 15000 });
  await page.getByTestId('ops-alerts').scrollIntoViewIfNeeded(); await page.screenshot({ path: 'shots/consent-07-admin-alerts.png' });
});

test('Admin S1: a retention job with no success in 36h shows as an error; a fresh one shows OK', async ({ page }) => {
  const now = new Date().toISOString(), old = new Date(Date.now() - 37 * 3600e3).toISOString();
  await page.route('**/rest/v1/rpc/retention_status', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
    { job: 'bookings', last_ok_at: now, last_error_at: null, last_error: null, stale: false }, { job: 'other', last_ok_at: old, last_error_at: old, last_error: 'canceling statement due to statement timeout', stale: true }]) }));
  await login(page, 'admin'); await page.goto(N + '/admin/setup');
  await expect(page.getByTestId('retention-run-other')).toContainText('has not finished successfully in the last 36 hours', { timeout: 15000 }); await expect(page.getByTestId('retention-run-other')).toHaveClass(/err/);
  await expect(page.getByTestId('retention-run-bookings')).toContainText('OK'); await page.getByTestId('ops-alerts').scrollIntoViewIfNeeded(); await page.screenshot({ path: 'shots/consent-08-admin-stale.png' });
});

test('admin: retention status fetch failure shows red error; missing job counts as stale', async ({ page }) => {
  let fail = true;
  await page.route('**/rest/v1/rpc/retention_status', r => fail ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"boom"}' })
    : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ job: 'bookings', last_ok_at: new Date().toISOString(), last_error_at: null, last_error: null, stale: false }]) }));
  await login(page, 'admin'); await page.goto(N + '/admin/setup');
  await expect(page.getByTestId('retention-status-error')).toHaveText("Couldn't load retention status", { timeout: 15000 });
  await expect(page.getByTestId('retention-status-error')).toHaveClass(/err/);
  fail = false; await page.reload();
  await expect(page.getByTestId('retention-run-other')).toContainText('has not finished successfully', { timeout: 15000 });
  await expect(page.getByTestId('retention-run-other')).toContainText('never'); await expect(page.getByTestId('retention-run-other')).toHaveClass(/err/);
  await expect(page.getByTestId('retention-status-error')).toHaveCount(0);
});
