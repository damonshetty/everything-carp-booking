import { test, expect } from '@playwright/test'; import fs from 'node:fs'; import path from 'node:path'; import { userPage, rndDate, fileDate, cleanAfter } from './helpers';
cleanAfter(test, 'onb');
const SHOT = (n: string) => path.join(__dirname, '..', 'shots', 'onb-' + n + '.png');
// S5: every onboarding step also shot at 1366px desktop width (onb-desk-*.png), then back to the 390px phone view
// B1: plus a real-viewport 390x844 shot scrolled to the bottom (onb-vp-*.png, not full-page), asserting the last button in main clears the fixed menu.
// B4: at 1366px the menu is a top bar (not a bottom phone bar) and the progress chips are at least 14px.
const dual = async (p: any, n: string) => { await p.screenshot({ path: SHOT(n), fullPage: true });
  await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(150); await p.screenshot({ path: SHOT('vp-' + n) });
  const g = await p.evaluate(() => { const nav = document.querySelector('nav.tabs')!.getBoundingClientRect(); const bs = [...document.querySelectorAll('main button, main a.btn')].filter(b => (b as HTMLElement).offsetParent); const last = bs.length ? bs[bs.length - 1].getBoundingClientRect() : null; return { navTop: nav.top, lastBottom: last ? last.bottom : 0 }; });
  expect(g.lastBottom, 'last button clears the menu on ' + n).toBeLessThanOrEqual(g.navTop);
  await p.setViewportSize({ width: 1366, height: 900 }); await p.evaluate(() => window.scrollTo(0, 0));
  const d = await p.evaluate(() => ({ navTop: document.querySelector('nav.tabs')!.getBoundingClientRect().top, navW: document.querySelector('nav.tabs')!.getBoundingClientRect().width, chip: parseFloat(getComputedStyle(document.querySelector('.steps span') || document.body).fontSize) }));
  expect(d.navTop, 'desktop menu at top').toBeLessThan(120); if (await p.locator('.steps span').count()) expect(d.chip).toBeGreaterThanOrEqual(14);
  await p.screenshot({ path: SHOT('desk-' + n), fullPage: true }); await p.setViewportSize({ width: 390, height: 844 }); };
const _unused_old_dual = async (p: any, n: string) => { await p.screenshot({ path: SHOT(n), fullPage: true }); await p.setViewportSize({ width: 1366, height: 900 }); await p.screenshot({ path: SHOT('desk-' + n), fullPage: true }); await p.setViewportSize({ width: 390, height: 844 }); };
const env = Object.fromEntries(fs.readFileSync(path.join(__dirname, '..', '..', '.env.test'), 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));

test('admin prefill draft → owner onboarding wizard with save-and-finish-later → diary mode bookings', async ({ browser }) => {
  test.setTimeout(180000);
  const ad = await userPage(browser, 'admin'); await ad.goto('/admin/setup'); await ad.getByTestId('admin-reset').click(); await expect(ad.getByTestId('admin-msg')).toContainText('reset');
  await ad.getByTestId('admin-venue').selectOption('900010'); await ad.getByTestId('admin-lakes').fill('Big Pit: Peg 1, Peg 2, Peg 3\nLily Pond: Lily 1');
  await ad.getByTestId('admin-save').click(); await expect(ad.getByTestId('admin-msg')).toContainText('Draft saved'); await ad.screenshot({ path: SHOT('admin-draft'), fullPage: true });
  const a = await userPage(browser, 'a'); expect((await a.goto('/admin/setup'))?.status()).toBe(404); // S2: server refuses non-admins
  const anon = await (await browser.newContext()).newPage(); expect((await anon.goto('/admin/setup'))?.status()).toBe(404);

  const o = await userPage(browser, 'owner'); await o.goto('/onboarding');
  await expect(o.getByTestId('onb-progress')).toHaveAttribute('aria-valuenow', '0'); await dual(o, '1-claim');
  await o.getByTestId('onb-claim').click(); await expect(o.getByTestId('onb-claim-pending')).toContainText('Claim pending');
  // pending: nothing public changes, no owner rights yet
  const pub = await (await fetch(env.SUPABASE_URL + '/rest/v1/venues?id=eq.900010&select=claimed_by', { headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY } })).json(); expect(pub[0]?.claimed_by ?? null).toBeNull();
  await o.getByTestId('onb-claim-code').click(); await expect(o.getByTestId('onb-claim-code-msg')).toContainText('never sent');
  await o.getByTestId('onb-claim-input').fill('000000'); await o.getByTestId('onb-claim-verify').click(); await expect(o.getByTestId('onb-msg')).toContainText('not right'); await dual(o, '1b-claim-pending');
  await ad.goto('/admin/setup'); await expect(ad.getByTestId('admin-claim-row')).toHaveCount(1); await expect(ad.getByTestId('admin-code-outbox')).toContainText('01632 960010');
  await ad.getByTestId('admin-claim-approve').click(); await expect(ad.getByTestId('admin-msg')).toContainText('Claim approved'); await expect(ad.getByTestId('admin-claim-log')).toContainText('approved'); await ad.screenshot({ path: SHOT('admin-claims'), fullPage: true });
  await o.reload(); await expect(o.getByTestId('onb-step-stripe')).toBeVisible();
  await expect(o.getByTestId('onb-step-stripe')).toContainText('TEST STUB'); await o.getByTestId('onb-stripe').click(); await expect(o.getByTestId('onb-stripe-done')).toBeVisible();
  await dual(o, '2-stripe-stub'); await o.getByTestId('onb-next').click();
  await expect(o.getByTestId('onb-draft')).toContainText('Big Pit: Peg 1, Peg 2, Peg 3'); await expect(o.getByTestId('onb-draft')).toContainText('Everything Carp prepared a draft'); await expect(o.getByTestId('onb-draft-source')).toHaveText(/^From your website, checked \d{1,2} [A-Z][a-z]+ \d{4}$/); await dual(o, '3-draft-review');
  await o.getByTestId('onb-draft-accept').click(); await expect(o.getByTestId('onb-draft')).toHaveCount(0); await expect(o.getByTestId('onb-lake-0')).not.toHaveValue('');
  await expect(o.getByTestId('onb-progress')).toHaveAttribute('aria-valuenow', '80');
  // save and finish later, then come back: resumes at the first unfinished step (policy)
  await o.getByTestId('onb-later').click(); await o.waitForURL('**/dashboard'); await expect(o.getByTestId('continue-setup')).toBeVisible(); await dual(o, '4-later-dashboard');
  await o.getByTestId('continue-setup').click(); await expect(o.getByTestId('onb-step-policy')).toBeVisible();
  await o.getByTestId('onb-back').click(); await expect(o.getByTestId('onb-price-night')).toHaveValue('25', { timeout: 15000 }); await o.getByTestId('onb-deposit').fill('30'); await expect(o.getByTestId('onb-price-preview')).toHaveText('£25.00 a night · deposit example: 30% of £50.00 (2 nights) = £15.00 taken now'); await dual(o, '5-prices');
  await o.getByTestId('onb-next').click(); await o.getByTestId('onb-free-days').fill('5'); await o.getByTestId('onb-after').selectOption('no_refund'); await dual(o, '6-policy');
  await o.getByTestId('onb-next').click(); await expect(o.getByTestId('onb-progress')).toHaveAttribute('aria-valuenow', '100');
  await o.getByTestId('onb-finish-online').click(); await expect(o.getByTestId('onb-msg')).toContainText('payouts switched on');
  await o.getByTestId('onb-finish-diary').click(); await expect(o.getByTestId('onb-finished')).toContainText('free diary mode'); await dual(o, '7-finished');
  // diary: phone booking, then an overlapping cash booking is refused by the same DB rule
  await o.goto('/dashboard'); await expect(o.getByTestId('diary-mode')).toBeVisible(); const d1 = fileDate('onb', Math.floor(Math.random() * 9)); const d2 = new Date(Date.parse(d1) + 2 * 864e5).toISOString().slice(0, 10); const d3 = new Date(Date.parse(d1) + 864e5).toISOString().slice(0, 10);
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
