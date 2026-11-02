import { test } from '@playwright/test'; import { userPage, rndDate, expect, login, clearDate, fileDate, cleanAfter } from './helpers';
cleanAfter(test, 'booking');
const LAKES = '/venue/example-lakes-test/book';

test('find: search, day-ticket/members filter, call to book', async ({ page }) => {
  await page.goto('/'); await expect(page.getByTestId('test-banner')).toBeVisible();
  await expect(page.getByTestId('venue-example-lakes-test')).toBeVisible();
  await page.getByTestId('mode-members_only').click(); await expect(page.getByTestId('venue-test-reed-lakes')).toBeVisible(); await expect(page.getByTestId('venue-example-lakes-test')).toHaveCount(0);
  await page.getByTestId('venue-test-reed-lakes').click(); await expect(page.getByTestId('call-to-book')).toContainText('Contact the club through its website'); await expect(page.getByTestId('call-to-book')).not.toContainText('01632'); await expect(page.getByTestId('book-now')).toHaveCount(0);
});

test('live: B sees A\'s hold appear via Realtime, and B cannot take the same swim', async ({ browser }) => {
  const d = fileDate('booking', 5); const A = await userPage(browser, 'a'); const B = await userPage(browser, 'b');
  for (const p of [A, B]) { await p.goto(`${LAKES}?arrive=${d}&nights=2`); await expect(p.getByTestId('live')).toContainText('Live', { timeout: 15000 }); }
  await expect(B.getByTestId('state-Swim-3-TEST-')).toHaveText('✓ Available');
  await A.getByTestId('swim-Swim-3-TEST-').click(); await A.getByTestId('hold').click(); await A.waitForURL(/\/hold\//);
  const t0 = Date.now(); await expect(B.getByTestId('state-Swim-3-TEST-')).toHaveText('⏳ Held', { timeout: 10000 }); console.log(`B saw Held after ${Date.now() - t0} ms (no reload)`);
  await expect(B.getByTestId('swim-Swim-3-TEST-')).toBeDisabled();
  await A.context().close(); await B.context().close();
});

test('race: two browsers click Hold on the same swim at the same moment, exactly one wins', async ({ browser }) => {
  const d = fileDate('booking', 8); const A = await userPage(browser, 'a'); const B = await userPage(browser, 'b');
  for (const p of [A, B]) { await p.goto(`${LAKES}?arrive=${d}&nights=3`); await expect(p.getByTestId('live')).toContainText('Live', { timeout: 15000 }); await p.getByTestId('swim-Swim-1-TEST-').click(); }
  await Promise.all([A.getByTestId('hold').click(), B.getByTestId('hold').click()]);
  const outcome = async (p: any) => Promise.race([p.waitForURL(/\/hold\//, { timeout: 10000 }).then(() => 'won'), p.getByTestId('hold-error').waitFor({ timeout: 10000 }).then(() => 'lost')]);
  const res = await Promise.all([outcome(A), outcome(B)]); console.log('race outcome A,B =', res);
  expect(res.filter(x => x === 'won')).toHaveLength(1); expect(res.filter(x => x === 'lost')).toHaveLength(1);
  const loser = res[0] === 'lost' ? A : B; await expect(loser.getByTestId('hold-error')).toContainText('already held or booked');
  await A.context().close(); await B.context().close();
});

test('full flow: hold, countdown, party by name, £0 fee, test confirm, QR, my bookings, self-cancel', async ({ page }) => {
  await login(page, 'a');
  // a random date can already have Swim 2 booked from earlier runs: try a few until Swim 2 is free
  for (let i = 0; i < 8; i++) { const d = fileDate('booking', 0); await page.goto(`${LAKES}?arrive=${d}&nights=2`); await expect(page.getByTestId('live')).toContainText('Live', { timeout: 15000 });
    await page.waitForTimeout(800); if (await page.getByTestId('swim-Swim-2-TEST-').isEnabled()) break; }
  await page.getByTestId('swim-Swim-2-TEST-').click(); await page.getByTestId('hold').click(); await page.waitForURL(/\/hold\//);
  await expect(page.getByTestId('countdown')).toHaveText(/^(10:00|9:\d\d)$/);
  await page.getByTestId('party-name').fill('Test Junior'); await page.getByTestId('party-type').selectOption('junior'); await page.getByTestId('party-add').click();
  await page.getByTestId('party-name').fill('Test Guest'); await page.getByTestId('party-type').selectOption('guest'); await page.getByTestId('party-add').click();
  await expect(page.getByTestId('fee')).toHaveText('£0.00'); await expect(page.getByTestId('total')).toHaveText('£100'); // 2 nights × (£30 + £15 junior + £5 guest)
  await expect(page.getByTestId('payment-placeholder')).toContainText('No Stripe');
  await page.getByTestId('test-confirm').click(); await page.waitForURL(/\/bookings\//); await expect(page.getByTestId('confirmed')).toBeVisible(); await expect(page.getByTestId('qr')).toBeVisible();
  const url = page.url(); await page.goto('/bookings'); await expect(page.getByTestId('booking-card').first()).toBeVisible();
  await page.goto(url); page.once('dialog', x => x.accept()); await page.getByTestId('cancel').click(); await expect(page.getByTestId('status')).toHaveText('cancelled'); await expect(page.getByTestId('cancel-msg')).toContainText('refund');
});

test('whole-lake exclusive blocks every swim for other anglers', async ({ browser }) => {
  const d = fileDate('booking', 4); const A = await userPage(browser, 'a'); const B = await userPage(browser, 'b'); const url = `/venue/test-heron-water/book?arrive=${d}&nights=1`;
  await B.goto(url); await expect(B.getByTestId('live')).toContainText('Live', { timeout: 15000 });
  await A.goto(url); await expect(A.getByTestId('live')).toContainText('Live', { timeout: 15000 }); await A.getByTestId('exclusive').click(); await A.waitForURL(/\/hold\//); await A.getByTestId('test-confirm').click(); await A.waitForURL(/\/bookings\//);
  await expect(B.getByTestId('state-Swim-A-TEST-')).toHaveText('✕ Booked'); await expect(B.getByTestId('state-Swim-B-TEST-')).toHaveText('✕ Booked'); await expect(B.getByTestId('exclusive')).toBeDisabled();
  A.once('dialog', x => x.accept()); await A.getByTestId('cancel').click(); await expect(A.getByTestId('status')).toHaveText('cancelled');
  await A.context().close(); await B.context().close();
});

test('search by date and party size', async ({ page }) => {
  await page.goto('/'); await page.getByTestId('venue-example-lakes-test').waitFor(); await page.getByTestId('search-arrive').fill(fileDate('booking', 7)); await page.getByTestId('search-party').selectOption('2'); await page.getByTestId('search-go').click();
  await expect(page.getByTestId('venue-example-lakes-test')).toContainText('swims free'); // swims 1-2 have capacity 2
  await expect(page.getByTestId('venue-test-heron-water')).toHaveCount(0); // capacity 1 swims only
});

test('venue dashboard: bookings list, calendar, block dates (and clash refused)', async ({ page }) => {
  await login(page, 'staff'); await page.goto('/dashboard'); await expect(page.getByTestId('dash-bookings')).toBeVisible(); await expect(page.getByTestId('calendar')).toBeVisible();
  const swimName = await page.getByTestId('block-target').locator('option').first().textContent() as string; await page.getByTestId('block-target').selectOption({ index: 0 });
  const d = await clearDate(page, swimName, fileDate('booking', 1).slice(0, 7)); const n = new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);
  await expect(page.getByTestId('block-target').locator('option', { hasText: 'Whole venue' })).toHaveCount(1);
  await page.getByTestId('block-from').fill(d); await page.getByTestId('block-to').fill(n); await page.getByTestId('block').click(); await expect(page.getByTestId('block-msg')).toHaveText('Dates blocked.');
  await page.getByTestId('block').click(); await expect(page.getByTestId('block-msg')).toContainText('clash');
  const mine = page.locator('div.row', { hasText: 'Unblock' }).filter({ hasText: new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '') });
  await expect(mine).toHaveCount(1); await mine.getByText('Unblock').click(); await expect(mine).toHaveCount(0);
});
