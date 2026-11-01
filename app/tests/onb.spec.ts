import { test, expect } from '@playwright/test'; import fs from 'node:fs'; import path from 'node:path'; import { userPage, rndDate } from './helpers';
const SHOT = (n: string) => path.join(__dirname, '..', 'shots', 'onb-' + n + '.png');
const env = Object.fromEntries(fs.readFileSync(path.join(__dirname, '..', '..', '.env.test'), 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));

test('admin prefill draft → owner onboarding wizard with save-and-finish-later → diary mode bookings', async ({ browser }) => {
  test.setTimeout(180000);
  const ad = await userPage(browser, 'admin'); await ad.goto('/admin/setup'); await ad.getByTestId('admin-reset').click(); await expect(ad.getByTestId('admin-msg')).toContainText('reset');
  await ad.getByTestId('admin-venue').selectOption('900010'); await ad.getByTestId('admin-lakes').fill('Big Pit: Peg 1, Peg 2, Peg 3\nLily Pond: Lily 1');
  await ad.getByTestId('admin-save').click(); await expect(ad.getByTestId('admin-msg')).toContainText('Draft saved'); await ad.screenshot({ path: SHOT('admin-draft'), fullPage: true });
  const a = await userPage(browser, 'a'); await a.goto('/admin/setup'); await expect(a.getByTestId('admin-refused')).toBeVisible();

  const o = await userPage(browser, 'owner'); await o.goto('/onboarding');
  await expect(o.getByTestId('onb-progress')).toHaveAttribute('aria-valuenow', '0'); await o.screenshot({ path: SHOT('1-claim'), fullPage: true });
  await o.getByTestId('onb-claim').click(); await expect(o.getByTestId('onb-step-stripe')).toBeVisible();
  await expect(o.getByTestId('onb-step-stripe')).toContainText('TEST STUB'); await o.getByTestId('onb-stripe').click(); await expect(o.getByTestId('onb-stripe-done')).toBeVisible();
  await o.screenshot({ path: SHOT('2-stripe-stub'), fullPage: true }); await o.getByTestId('onb-next').click();
  await expect(o.getByTestId('onb-draft')).toContainText('Big Pit: Peg 1, Peg 2, Peg 3'); await o.screenshot({ path: SHOT('3-draft-review'), fullPage: true });
  await o.getByTestId('onb-draft-accept').click(); await expect(o.getByTestId('onb-draft')).toHaveCount(0); await expect(o.getByTestId('onb-lake-0')).not.toHaveValue('');
  await expect(o.getByTestId('onb-progress')).toHaveAttribute('aria-valuenow', '80');
  // save and finish later, then come back: resumes at the first unfinished step (policy)
  await o.getByTestId('onb-later').click(); await o.waitForURL('**/dashboard'); await expect(o.getByTestId('continue-setup')).toBeVisible(); await o.screenshot({ path: SHOT('4-later-dashboard'), fullPage: true });
  await o.getByTestId('continue-setup').click(); await expect(o.getByTestId('onb-step-policy')).toBeVisible();
  await o.getByTestId('onb-back').click(); await expect(o.getByTestId('onb-price-night')).toHaveValue('25', { timeout: 15000 }); await o.getByTestId('onb-deposit').fill('30'); await o.screenshot({ path: SHOT('5-prices'), fullPage: true });
  await o.getByTestId('onb-next').click(); await o.getByTestId('onb-free-days').fill('5'); await o.getByTestId('onb-after').selectOption('no_refund'); await o.screenshot({ path: SHOT('6-policy'), fullPage: true });
  await o.getByTestId('onb-next').click(); await expect(o.getByTestId('onb-progress')).toHaveAttribute('aria-valuenow', '100');
  await o.getByTestId('onb-finish-diary').click(); await expect(o.getByTestId('onb-finished')).toContainText('free diary mode'); await o.screenshot({ path: SHOT('7-finished'), fullPage: true });
  // diary: phone booking, then an overlapping cash booking is refused by the same DB rule
  await o.goto('/dashboard'); await expect(o.getByTestId('diary-mode')).toBeVisible(); const d1 = rndDate(2028); const d2 = new Date(Date.parse(d1) + 2 * 864e5).toISOString().slice(0, 10); const d3 = new Date(Date.parse(d1) + 864e5).toISOString().slice(0, 10);
  await o.getByTestId('diary-from').fill(d1); await o.getByTestId('diary-to').fill(d2); await o.getByTestId('diary-name').fill('Test Caller'); await o.getByTestId('diary-paid').fill('20');
  await o.getByTestId('diary-add').click(); await expect(o.getByTestId('diary-msg')).toContainText('Added EC-'); await expect(o.getByTestId('dash-bookings')).toContainText('Test Caller (phone)');
  await o.getByTestId('diary-from').fill(d3); await o.getByTestId('diary-to').fill(d2); await o.getByTestId('diary-name').fill('Second Caller'); await o.getByTestId('diary-source').selectOption('cash');
  await o.getByTestId('diary-add').click(); await expect(o.getByTestId('diary-msg')).toContainText('already booked'); await o.getByTestId('diary-card').scrollIntoViewIfNeeded(); await o.screenshot({ path: SHOT('8-diary-overlap') });
  // the confirm/date boxes stack on a 390px screen (no overflow)
  const w = await o.evaluate(() => document.documentElement.scrollWidth); expect(w).toBeLessThanOrEqual(390);
});

test('Bookable filter count equals venues with booking enabled; others say Book by phone/email', async ({ page }) => {
  const r = await fetch(env.SUPABASE_URL + '/rest/v1/venues?bookable=eq.true&select=id', { headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY } }); const n = (await r.json()).length; expect(n).toBeGreaterThan(0);
  await page.goto('/'); await expect(page.getByTestId('label-phone').first()).toHaveText('Book by phone/email');
  await page.getByTestId('filter-bookable').click(); await expect(page.getByTestId('list-count')).toHaveText(new RegExp('^' + n + ' bookable TEST venue'));
  await expect(page.getByTestId('label-bookable')).toHaveCount(n); await expect(page.getByTestId('label-phone')).toHaveCount(0); await page.screenshot({ path: SHOT('bookable-filter'), fullPage: true });
});

test('angler messages land in the test outbox only (never sent)', async ({ browser }) => {
  const a = await userPage(browser, 'a'); await a.goto('/outbox'); await expect(a.getByTestId('outbox-note')).toContainText('never sent');
  await expect(a.getByTestId('outbox-confirmation').first()).toContainText('Booking confirmed'); await expect(a.getByTestId('outbox-reminder').first()).toContainText('not sent');
  await a.screenshot({ path: SHOT('outbox'), fullPage: true });
});
