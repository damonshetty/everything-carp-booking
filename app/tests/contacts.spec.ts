// Damon's rule (TEST only): never show club volunteers' personal names or mobiles. Only business-flagged venue numbers; clubs -> website; unsure -> hidden.
import { test } from '@playwright/test'; import path from 'node:path'; import { expect } from './helpers';
const E = 'http://localhost:8081', SHOT = (n: string) => path.join(__dirname, '..', 'shots', 'contacts-' + n + '.png'), MSHOT = (n: string) => path.join(__dirname, '..', '..', 'mobile', 'shots', 'contacts-' + n + '.png');
test('Next: club water shows the website line, unflagged venue shows no number, flagged venue shows its booking line', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/');
  const reed = page.getByTestId('venue-test-reed-lakes'); await expect(reed.getByTestId('club-contact')).toHaveText('Contact the club through its website'); await expect(reed).not.toContainText(/0\d{4} ?\d{6}/);
  const kf = page.getByTestId('venue-test-kingfisher-pits'); await expect(kf.getByTestId('contact-none')).toBeVisible(); await expect(kf).not.toContainText('01632 960010');
  await reed.scrollIntoViewIfNeeded(); await page.screenshot({ path: MSHOT('next-search') });
  await page.goto('/venue/test-reed-lakes'); await expect(page.getByTestId('call-to-book')).toContainText('Contact the club through its website'); await expect(page.locator('main')).not.toContainText(/01632 9601\d\d|960003/);
  await page.screenshot({ path: MSHOT('next-club-venue'), fullPage: true });
  await page.goto('/venue/test-kingfisher-pits'); await expect(page.locator('main')).not.toContainText('01632 960010');
});
test('Expo: same rule on search and venue page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(E + '/'); const reed = page.getByTestId('venue-test-reed-lakes'); await expect(reed).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('club-contact').first()).toContainText('Contact the club through its website'); await expect(page.getByText('Call 01632 960003')).toHaveCount(0); await expect(page.getByText('Call 01632 960010')).toHaveCount(0);
  await page.screenshot({ path: MSHOT('expo-search') });
  await page.goto(E + '/venue/test-reed-lakes'); await expect(page.getByTestId('call-to-book')).toContainText('Contact the club through its website', { timeout: 20000 }); await expect(page.getByTestId('call-to-book')).not.toContainText('01632');
  await page.screenshot({ path: MSHOT('expo-club-venue') });
});
