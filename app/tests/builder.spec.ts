// Booking-builder brief items 1, 3, 5 (TEST project only; nothing is ever sent).
import { test } from '@playwright/test'; import path from 'node:path'; import { userPage, expect, fileDate, cleanAfter, env } from './helpers';
cleanAfter(test, 'builder');
const E = 'http://localhost:8081', SHOT = (n: string) => path.join(__dirname, '..', 'shots', 'builder-' + n + '.png'), MSHOT = (n: string) => path.join(__dirname, '..', '..', 'mobile', 'shots', 'builder-' + n + '.png');
const bookableCount = async () => { const r = await fetch(env.SUPABASE_URL + '/rest/v1/venues?is_test=eq.true&bookable=eq.true&select=id', { headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY } }); return (await r.json()).length as number; };

test('Next: non-bookable venues show Book by phone/email with their listed phone link; Bookable filter count = booking-enabled venues', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); const n = await bookableCount(); expect(n).toBeGreaterThan(0);
  await page.goto('/'); const reed = page.getByTestId('venue-test-reed-lakes');
  await expect(reed.getByTestId('label-phone')).toHaveText('Book by phone/email'); await expect(reed.getByTestId('club-contact')).toHaveText('Contact the club through its website'); await expect(reed.getByTestId('club-contact')).toHaveAttribute('href', /^https:\/\//); await expect(reed).not.toContainText('01632');
  await expect(page.getByTestId('venue-example-lakes-test').getByTestId('label-bookable')).toHaveText('Bookable');
  await expect(page.locator('a a')).toHaveCount(0); // no nested links
  const site = page.getByTestId('site-link').first(); await expect(site).toHaveAttribute('href', /^https?:\/\//); await expect(site).toHaveText(/Book on their site|Contact details on their site/);
  await page.screenshot({ path: SHOT('next-find'), fullPage: true });
  await page.getByTestId('filter-bookable').click(); await expect(page.getByTestId('filter-bookable')).toHaveText('Bookable');
  await expect(page.getByTestId('list-count')).toHaveText(new RegExp('^' + n + ' bookable TEST venue')); await expect(page.getByTestId('label-bookable')).toHaveCount(n); await expect(page.getByTestId('label-phone')).toHaveCount(0);
  await page.screenshot({ path: SHOT('next-bookable-on'), fullPage: true });
});

test('Expo: Bookable chip shows and filters to the booking-enabled count; Reed Lakes shows its phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); const n = await bookableCount();
  await page.goto(E + '/'); const reed = page.getByTestId('venue-test-reed-lakes'); await expect(reed).toBeVisible({ timeout: 20000 });
  await expect(reed).toContainText('Book by phone/email'); await expect(page.getByTestId('club-contact').first()).toContainText('Contact the club through its website'); await expect(page.getByText('Call 01632 960003')).toHaveCount(0);
  await expect(page.getByTestId('filter-bookable')).toContainText(`Bookable (${n})`); await page.screenshot({ path: MSHOT('expo-find') });
  await page.getByTestId('filter-bookable').click(); await expect(page.getByTestId('count')).toHaveText(new RegExp('^' + n + ' bookable TEST venue'));
  await expect(page.getByTestId('label-bookable')).toHaveCount(n); await expect(page.getByTestId('label-phone')).toHaveCount(0); await expect(page.getByTestId('bk-note')).toBeVisible();
  await page.screenshot({ path: MSHOT('expo-bookable-on') });
});

test('one test booking writes exactly one confirmation + one reminder to the outbox, none sent; admin outbox and data checks show', async ({ browser }) => {
  const d = fileDate('builder', 1); const A = await userPage(browser, 'a'); await A.setViewportSize({ width: 390, height: 844 });
  await A.goto(`/venue/example-lakes-test/book?arrive=${d}&nights=1`); await expect(A.getByTestId('live')).toContainText('Live', { timeout: 15000 });
  await A.getByTestId('swim-Swim-2-TEST-').click(); await A.getByTestId('hold').click(); await A.waitForURL(/\/hold\//); await A.getByTestId('test-confirm').click(); await A.waitForURL(/\/bookings\//);
  const bid = A.url().split('/bookings/')[1].split(/[?#/]/)[0]; await A.context().close();
  const ad = await userPage(browser, 'admin'); await ad.setViewportSize({ width: 390, height: 844 }); await ad.goto('/admin/outbox');
  await expect(ad.getByTestId('admin-outbox-note')).toContainText('never sent');
  await expect(ad.locator(`[data-testid="admin-outbox-confirmation"][data-booking="${bid}"]`)).toHaveCount(1);
  const rem = ad.locator(`[data-testid="admin-outbox-reminder"][data-booking="${bid}"]`); await expect(rem).toHaveCount(1); await expect(rem).toContainText('transactional'); await expect(rem).toContainText('not sent');
  await expect(ad.locator('[data-booking]', { hasText: 'marketing' })).toHaveCount(0);
  await ad.screenshot({ path: SHOT('admin-outbox'), fullPage: true });
  await ad.goto('/admin/setup'); await expect(ad.getByTestId('data-checks')).toContainText(/Nightly data checks (OK|found problems)/); await expect(ad.getByTestId('data-checks')).toContainText('cross-user rows visible: 0');
  await ad.getByTestId('data-checks').scrollIntoViewIfNeeded(); await ad.screenshot({ path: SHOT('admin-data-checks'), fullPage: true });
  await ad.context().close();
});
