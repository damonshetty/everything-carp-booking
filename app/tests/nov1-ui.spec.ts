// 1 Nov reviewer leftovers on the Expo web build (:8081). Writes ../mobile/shots/nov1-*.png
import { test, expect } from '@playwright/test';
import { fileDate, cleanAfter } from './helpers';
cleanAfter(test, 'nov1-ui');
const B = 'http://localhost:8081', S = '../mobile/shots/nov1-';
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
test('Find: no timing readout, 3 quick chips + Filters sheet, month calendar', async ({ page }) => {
  await page.goto(B + '/'); await page.getByTestId('dir-count').filter({ hasText: /\d venues?/ }).waitFor({ timeout: 20000 });
  await expect(page.getByTestId('dir-count')).not.toContainText(' ms'); await expect(page.locator('body')).not.toContainText('shown in');
  for (const id of ['near-me', 'night-yes', 'book-online', 'filters']) await expect(page.getByTestId(id)).toBeVisible();
  await expect(page.getByTestId('night-unknown-sheet')).toHaveCount(0); await page.screenshot({ path: S + 'find-quick-chips.png' });
  await page.getByTestId('filters').click(); await page.getByTestId('filters-sheet').waitFor(); await page.getByTestId('mode-day_ticket').click(); await page.screenshot({ path: S + 'filters-sheet.png' });
  await page.getByTestId('filters-done').click(); await expect(page.getByTestId('filters')).toContainText('Filters (1)');
  await page.getByTestId('filters').click(); await page.getByTestId('filters-clear').click(); await page.getByTestId('filters-done').click(); await expect(page.getByTestId('filters')).toHaveText('Filters');
  await page.getByTestId('dates-toggle').click(); await page.getByTestId('open-calendar').click(); await page.getByTestId('calendar-sheet').waitFor();
  await page.getByTestId('cal-next').click(); await page.getByTestId('cal-next').click(); await page.screenshot({ path: S + 'calendar-sheet.png' });
  const day = page.locator('[data-testid^="cal-20"]').nth(14); const id = (await day.getAttribute('data-testid'))!.slice(4); await day.click();
  await expect(page.getByTestId('calendar-sheet')).toHaveCount(0); await expect(page.getByTestId('date-' + id)).toBeVisible();
});
test('swim sheet hides example data; hold timer explains 0; cancel behind menu with refund', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto(B + '/login'); await page.getByTestId('login-a').click(); await page.waitForTimeout(3000);
  await page.goto(B + '/'); const card = page.locator('[data-testid^="venue-"]', { hasText: 'Book online' }).first(); await card.click();
  await expect(page.locator('body')).not.toContainText('placeholder'); await page.getByTestId('book-now').click(); await page.getByTestId('live').waitFor({ timeout: 15000 });
  // own date band (not today's nights, which other tests and earlier runs fill up)
  await page.goto(page.url().split('?')[0] + `?arrive=${fileDate('nov1-ui', Math.floor(Math.random() * 9))}&nights=1`); await page.getByTestId('live').waitFor({ timeout: 15000 }); await expect(page.getByTestId('checking-availability')).toHaveCount(0, { timeout: 15000 });
  await page.locator('[data-testid^="info-"]').first().click(); await page.getByTestId('no-details').waitFor(); await expect(page.getByTestId('sheet-depth')).toHaveCount(0);
  await page.screenshot({ path: S + 'swim-sheet-hidden.png' }); await page.getByTestId('show-example').click(); await expect(page.getByTestId('example-flag')).toBeVisible(); await page.getByTestId('sheet-close').click();
  await page.locator('[data-testid^="swim-"][data-state="free"]').first().click(); await page.getByTestId('sheet-hold').click(); await page.getByTestId('countdown').waitFor({ timeout: 15000 });
  await expect(page.getByTestId('hold-end')).toContainText(/Held until \d\d:\d\d, then the swim is released/); await expect(page.getByTestId('payment-placeholder')).toBeVisible();
  await page.screenshot({ path: S + 'hold-timer.png' });
  await page.getByTestId('test-confirm').click(); await page.getByTestId('confirmed').waitFor({ timeout: 15000 });
  await expect(page.getByTestId('cancel')).toHaveCount(0); await page.getByTestId('more').click(); await page.getByTestId('cancel').click();
  await expect(page.getByTestId('refund')).toContainText('£'); await page.getByTestId('cancel-confirm').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'cancel-confirm.png' });
  await page.getByTestId('cancel-yes').click(); await page.getByTestId('cancel-msg').waitFor({ timeout: 15000 });
});
