// Venue Growth round 3 + Marketing Research round 2 (TEST project only; nothing is ever sent).
import { test } from '@playwright/test'; import path from 'node:path'; import { userPage, login, expect, fileDate, cleanAfter } from './helpers';
cleanAfter(test, 'r3');
const E = 'http://localhost:8081', SHOT = (n: string) => path.join(__dirname, '..', 'shots', 'r3-' + n + '.png'), MSHOT = (n: string) => path.join(__dirname, '..', '..', 'mobile', 'shots', 'r3-' + n + '.png');
const pad = async (p: any) => p.evaluate(() => { const m = document.querySelector('main')!; const n = document.querySelector('.tabs') as HTMLElement;
  return { pad: parseFloat(getComputedStyle(m).paddingBottom), nav: n.offsetHeight - parseFloat(getComputedStyle(n).paddingBottom || '0') }; });

test('VG3: venue screens pad the bottom by exactly the venue nav height; placeholders use [… TBC]', async ({ browser }) => {
  const o = await userPage(browser, 'owner'); await o.setViewportSize({ width: 390, height: 844 });
  for (const u of ['/dashboard', '/dashboard/import', '/onboarding']) { await o.goto(u); await expect(o.getByTestId('tabs-venue')).toBeVisible(); await o.waitForTimeout(300);
    const r = await pad(o); expect(r.nav).toBeGreaterThan(40); expect(Math.abs(r.pad - r.nav)).toBeLessThanOrEqual(1);
    await expect(o.locator('main')).not.toContainText('DAMON'); }
  await o.screenshot({ path: MSHOT('vg-onboarding-bottom') }); await o.context().close();
});

test('MR2: search pads by nav height, grouped chips, unambiguous prices, Bookable footer link clears the filter (Next)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('/'); await expect(page.getByTestId('venue-example-lakes-test')).toBeVisible();
  const r = await pad(page); expect(Math.abs(r.pad - r.nav)).toBeLessThanOrEqual(1);
  await expect(page.getByTestId('fgroup-ticket')).toContainText('Ticket'); await expect(page.getByTestId('fgroup-ticket').locator('button')).toHaveText(['Day ticket', 'Members only']);
  await expect(page.getByTestId('fgroup-nights').locator('button')).toHaveText(['Any', 'Night fishing', 'Day only', 'Unknown']);
  await expect(page.getByTestId('fgroup-booking').locator('button')).toHaveText(['Bookable', 'Books on own site']);
  for (const t of await page.getByTestId('card-price').allInnerTexts()) expect(t).toMatch(/^(Day ticket £[\d.]+( · Night \(24 hours\) £[\d.]+)?|From £[\d.]+ per night \(24 hours\)|Price not published)$/);
  await page.screenshot({ path: MSHOT('next-search-groups') });
  await page.getByTestId('filter-bookable').click(); const more = page.getByTestId('more-phone'); await expect(more).toHaveText(/^Plus [\d,]+ more venues that book by phone or email$/);
  await more.scrollIntoViewIfNeeded(); await page.screenshot({ path: MSHOT('next-bookable-footer') });
  await more.click(); await expect(page.getByTestId('filter-bookable')).toHaveAttribute('aria-pressed', 'false'); await expect(page.getByTestId('label-phone').first()).toBeVisible();
});

test('MR2: Expo search: grouped filter sheet, price label, Bookable footer link', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto(E + '/'); await expect(page.getByTestId('venue-test-reed-lakes')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('card-price').first()).toHaveText(/^(Day ticket £|From £|Price not published)/);
  await page.getByTestId('filters').click(); const sh = page.getByTestId('filters-sheet'); for (const t of ['TICKET', 'NIGHTS', 'BOOKING', 'Books on own site', 'Unknown']) await expect(sh).toContainText(t);
  await page.screenshot({ path: MSHOT('expo-filter-groups') }); await page.getByTestId('filters-done').click();
  await page.getByTestId('filter-bookable').click(); await expect(page.getByTestId('more-phone')).toContainText(/Plus [\d,]+ more venues that book by phone or email/);
  await page.screenshot({ path: MSHOT('expo-bookable-footer') });
  await page.getByTestId('more-phone').click(); await expect(page.getByTestId('label-phone').first()).toBeVisible();
});

test('MR2: outbox reminder details + .ics on confirmation; arrival info only from venue data', async ({ browser }) => {
  const d = fileDate('r3', 1); const A = await userPage(browser, 'a'); await A.setViewportSize({ width: 390, height: 844 });
  await A.goto(`/venue/example-lakes-test/book?arrive=${d}&nights=1`); await expect(A.getByTestId('live')).toContainText('Live', { timeout: 15000 });
  await A.getByTestId('swim-Swim-2-TEST-').click(); await A.getByTestId('hold').click(); await A.waitForURL(/\/hold\//); await A.getByTestId('test-confirm').click(); await A.waitForURL(/\/bookings\//);
  const bid = A.url().split('/bookings/')[1].split(/[?#/]/)[0];
  await A.getByTestId('arrival-link').click(); await A.waitForURL(/\/arrival$/);
  await expect(A.getByTestId('arrival-times')).toContainText('Arrive from 12:00. Leave by 11:00.'); await expect(A.getByTestId('arrival-postcode')).toHaveText('TE5 7AA'); await expect(A.getByTestId('arrival-directions-link')).toHaveAttribute('href', 'https://www.google.com/maps/dir/?api=1&destination=TE5%207AA');
  await expect(A.getByTestId('arrival-bring')).toContainText('Unhooking mat and sling required'); await expect(A.getByTestId('arrival-contact')).toContainText('01632 960001'); await expect(A.locator('main')).not.toContainText('01632 960101'); await expect(A.locator('main')).not.toContainText(/bailiff/i);
  await expect(A.getByTestId('arrival-swim-map')).toBeVisible(); await A.screenshot({ path: MSHOT('arrival-info'), fullPage: true }); await A.screenshot({ path: SHOT('arrival-info'), fullPage: true }); await A.screenshot({ path: MSHOT('arrival-postcode-directions'), fullPage: true });
  await A.context().close();
  const ad = await userPage(browser, 'admin'); await ad.setViewportSize({ width: 1366, height: 900 }); await ad.goto('/admin/outbox');
  const rem = ad.locator(`[data-testid="admin-outbox-reminder"][data-booking="${bid}"]`); await expect(rem).toHaveCount(1);
  for (const t of ['Arrival time: from 12:00', '/venue/example-lakes-test#rules', 'To cancel, open', 'Venue contact: 01632 960001.', `/bookings/${bid}/arrival`]) await expect(rem).toContainText(t);
  await expect(rem).not.toContainText(/offer|discount|newsletter|promo/i);
  const conf = ad.locator(`[data-testid="admin-outbox-confirmation"][data-booking="${bid}"]`); await expect(conf.getByTestId('outbox-attachment')).toContainText(/everything-carp-.*\.ics/);
  const href = await conf.getByTestId('outbox-attachment').locator('a').getAttribute('href'); const ics = decodeURIComponent(href!.split(',').slice(1).join(','));
  expect(ics).toContain('BEGIN:VCALENDAR'); expect(ics.replace(/\r\n /g, '')).toContain('LOCATION:Example Lakes (TEST - not a real venue)\\, TE5 7AA\r\n'); expect(ics).not.toMatch(/bailiff|960101/i); expect(ics).toContain(`UID:${bid}@booking.everythingcarp.invalid`); expect(ics).toContain('DTSTART;TZID=Europe/London:' + d.replace(/-/g, '') + 'T120000');
  await ad.screenshot({ path: SHOT('admin-outbox-1366'), clip: { x: 0, y: 0, width: 1366, height: 900 } });
  await rem.getByTestId('outbox-preview-open').click(); const pv = ad.getByTestId('outbox-preview'); await expect(pv).toContainText('has not been sent'); await expect(ad.getByTestId('outbox-preview-body')).toContainText('Arrival time');
  await pv.scrollIntoViewIfNeeded(); await pv.screenshot({ path: SHOT('outbox-message-preview') });
  await ad.context().close();
});
