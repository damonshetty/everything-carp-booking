import { test } from '@playwright/test'; import { login, rndDate, fileDate, cleanAfter } from './helpers';
cleanAfter(test, 'shots');
test('phone screenshots 390px', async ({ page }) => {
  const s = (n: string) => page.screenshot({ path: `shots/${n}.png`, fullPage: true }); const d = fileDate('shots');
  await page.goto('/login'); await s('01-login'); await login(page, 'a');
  await page.goto('/'); await page.getByTestId('venue-example-lakes-test').waitFor(); await s('02-find'); await page.goto('/venue/example-lakes-test'); await page.getByTestId('book-now').waitFor(); await s('03-venue');
  await page.goto('/venue/test-reed-lakes'); await page.getByTestId('call-to-book').waitFor(); await s('04-call-to-book');
  await page.goto(`/venue/example-lakes-test/book?arrive=${d}&nights=2`); await page.getByTestId('live').filter({ hasText: 'Live' }).waitFor(); await page.locator('button.swim[data-testid^="swim-"]:not([disabled])').first().click(); /* any free swim: a random 2035 date can already be booked from an earlier run */ await s('05-pick-swim');
  await page.getByTestId('hold').click(); await page.waitForURL(/\/hold\//); await page.getByTestId('party-name').fill('Test Junior'); await page.getByTestId('party-type').selectOption('junior'); await page.getByTestId('party-add').click(); await s('06-hold-summary');
  await page.getByTestId('test-confirm').click(); await page.waitForURL(/\/bookings\//); await page.getByTestId('qr').waitFor(); await s('07-booking-qr');
  await page.goto('/bookings'); await page.getByTestId('booking-card').first().waitFor(); await s('08-my-bookings'); await page.goto('/account'); await s('09-account');
  await login(page, 'staff'); await page.goto('/dashboard'); await page.getByTestId('calendar').waitFor(); await s('10-dashboard');
});
