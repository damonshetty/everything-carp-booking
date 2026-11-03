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
  const MS = (n: string) => path.join(__dirname, '..', '..', 'mobile', 'shots', 'vg-' + n + '.png'); const both = async (n: string) => { await dual(o, n); await o.screenshot({ path: MS(n), fullPage: true }); };
  await expect(o.getByTestId('onb-progress-label')).toContainText('Step 1 of 6'); await expect(o.getByTestId('onb-progress')).toHaveAttribute('aria-valuenow', '0');
  await expect(o.getByTestId('onb-who')).toContainText('Everything Carp is a UK carp fishing site'); await expect(o.getByTestId('onb-who')).toContainText('[FEE WORDING TBC] Free for venues during the pilot. No fees for anglers.');
  await expect(o.getByTestId('onb-next-steps')).toContainText('We aim to approve within [APPROVAL TIME TBC]'); await both('1-claim');
  await o.getByTestId('onb-claim').click(); await expect(o.getByTestId('onb-claim-pending')).toContainText('Claim pending');
  // pending: nothing public changes, no owner rights yet
  const pub = await (await fetch(env.SUPABASE_URL + '/rest/v1/venues?id=eq.900010&select=claimed_by', { headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY } })).json(); expect(pub[0]?.claimed_by ?? null).toBeNull();
  await o.getByTestId('onb-claim-code').click(); await expect(o.getByTestId('onb-claim-code-msg')).toContainText('never sent');
  await o.getByTestId('onb-claim-input').fill('000000'); await o.getByTestId('onb-claim-verify').click(); await expect(o.getByTestId('onb-msg')).toContainText('not right'); await dual(o, '1b-claim-pending');
  await ad.goto('/admin/setup'); await expect(ad.getByTestId('admin-claim-row')).toHaveCount(1); await expect(ad.getByTestId('admin-code-outbox')).toContainText('01632 960010');
  await ad.getByTestId('admin-claim-approve').click(); await expect(ad.getByTestId('admin-msg')).toContainText('Claim approved'); await expect(ad.getByTestId('admin-claim-log')).toContainText('approved'); await ad.screenshot({ path: SHOT('admin-claims'), fullPage: true });
  // straight after the claim: our prepared draft, Accept is the main button, manual form behind "Change something"
  await o.reload(); await expect(o.getByTestId('onb-claimed')).toBeVisible(); await expect(o.getByTestId('onb-draft')).toContainText('Big Pit: Peg 1, Peg 2, Peg 3');
  await expect(o.getByTestId('onb-draft-source')).toHaveText(/^From your website, checked \d{1,2} [A-Z][a-z]+ \d{4}$/); await expect(o.getByTestId('onb-draft-prices')).toContainText('Deposit 25%');
  await expect(o.getByTestId('onb-draft-accept')).toHaveClass(/^btn$/); await expect(o.getByTestId('onb-draft-change')).toHaveClass(/sec/); await expect(o.getByTestId('onb-lake-0')).toHaveCount(0); await both('2-draft-after-claim');
  await o.getByTestId('onb-draft-accept').click();
  // payments step: plain copy, no account ids, a real skip button
  await expect(o.getByTestId('onb-step-stripe')).toBeVisible(); await expect(o.getByTestId('onb-progress-label')).toContainText('Step 2 of 6: Get paid online (optional)');
  await expect(o.getByTestId('onb-stripe-copy')).toHaveText("Anglers' payments go straight into your own bank account via Stripe. We never hold your money.");
  await expect(o.locator('main')).not.toContainText('acct_'); await expect(o.locator('main')).not.toContainText(/Express|payouts|STUB/); await both('3-get-paid');
  await o.getByTestId('onb-stripe-skip').click(); await expect(o.getByTestId('onb-step-lakes')).toBeVisible();
  // accepted draft values are in every field (deposit was falling back to 30% instead of 25%)
  await expect(o.getByTestId('onb-lake-0')).toHaveValue('Big Pit'); await expect(o.getByTestId('onb-swims-0')).toHaveValue('Peg 1, Peg 2, Peg 3'); await expect(o.getByTestId('onb-lake-1')).toHaveValue('Lily Pond');
  await o.getByTestId('onb-next').click(); await expect(o.getByTestId('onb-price-night')).toHaveValue('25'); await expect(o.getByTestId('onb-price-day')).toHaveValue('10'); await expect(o.getByTestId('onb-deposit')).toHaveValue('25');
  await expect(o.getByTestId('onb-price-preview')).toHaveText('£25.00 a night · deposit example: 25% of £50.00 (2 nights) = £12.50 taken now');
  await expect(o.getByTestId('onb-fee')).toHaveText('[FEE WORDING TBC] Free for venues during the pilot. No fees for anglers.'); await expect(o.locator('main')).not.toContainText(/\bever\b/i); await both('4-prices');
  await expect(o.getByTestId('onb-progress')).toHaveAttribute('aria-valuenow', '60');
  // save and finish later, then come back: resumes at the first unfinished step (policy). Venue mode hides angler tabs, short title.
  await o.getByTestId('onb-later').click(); await o.waitForURL('**/dashboard'); await expect(o.getByTestId('continue-setup')).toBeVisible();
  await expect(o.getByTestId('tabs-venue')).toBeVisible(); await expect(o.locator('nav.tabs')).not.toContainText(/Find|Map|Bookings/); await expect(o.locator('header.h')).toHaveText('Kingfisher Pits'); await both('5-later-dashboard');
  await o.getByTestId('continue-setup').click(); await expect(o.getByTestId('onb-step-policy')).toBeVisible(); await expect(o.locator('header.h')).toHaveText('Set up Kingfisher Pits');
  // cancellation: nothing chosen by default, presets, plain-English preview
  await expect(o.locator('[data-testid^="onb-preset-"]:checked')).toHaveCount(0); await expect(o.getByTestId('onb-policy-preview')).toContainText('Choose an option above');
  await o.getByTestId('onb-next').click(); await expect(o.getByTestId('onb-msg')).toHaveText('Choose a cancellation policy first.'); await expect(o.getByTestId('onb-step-policy')).toBeVisible();
  await o.getByTestId('onb-preset-free7').check(); await expect(o.getByTestId('onb-policy-preview')).toContainText('Anglers can cancel up to 7 days before arrival and get all their money back. After that, you keep the deposit (25% of the price) and they get the rest back.');
  await both('6-policy');
  await o.getByTestId('onb-next').click(); await expect(o.getByTestId('onb-progress')).toHaveAttribute('aria-valuenow', '80'); await expect(o.getByTestId('onb-progress-label')).toContainText('Step 6 of 6');
  // finish: what-happens-next checklist, placeholders, call link and price list (nothing sent)
  for (const k of ['claim', 'lakes', 'prices', 'policy']) await expect(o.getByTestId('onb-check-' + k)).toContainText('✓');
  await expect(o.getByTestId('onb-call')).toContainText('Book a 10-minute call'); await expect(o.getByTestId('onb-call')).toContainText('[CALL LINK TBC]'); await expect(o.getByTestId('onb-signoff')).toContainText('Damon and Danny, Everything Carp');
  await expect(o.getByTestId('onb-pl-thanks')).toHaveCount(0); await o.getByTestId('onb-pl-send').click(); await expect(o.getByTestId('onb-pl-msg')).toHaveText('Paste your prices or choose a file first.'); await expect(o.getByTestId('onb-pl-thanks')).toHaveCount(0);
  { const lb = await o.locator('label[for="onb-pl-paste"]').boundingBox(); const ta = await o.getByTestId('onb-pl-paste').boundingBox(); const card = await o.getByTestId('onb-price-list').boundingBox(); expect(lb!.y + lb!.height).toBeLessThanOrEqual(ta!.y + 1); expect(ta!.width).toBeGreaterThan(card!.width - 40); } await o.getByTestId('onb-price-list').scrollIntoViewIfNeeded(); await o.getByTestId('onb-price-list').screenshot({ path: MS('7a-price-list-box') });
  await o.getByTestId('onb-pl-paste').fill('TEST 24h £30, 48h £55'); await o.getByTestId('onb-pl-send').click(); await expect(o.getByTestId('onb-pl-thanks')).toContainText('Nothing has been published'); await expect(o.getByTestId('onb-pl-paste')).toHaveCount(0); await expect(o.getByTestId('onb-pl-send')).toHaveCount(0);
  await expect(o.getByTestId('onb-finish-diary')).toHaveClass(/^btn$/); await both('7-finish-checklist');
  await expect(o.getByTestId('onb-finish-online')).toHaveCount(0); await expect(o.getByTestId('onb-online-later')).toBeVisible();
  await o.getByTestId('onb-finish-diary').click(); await expect(o.getByTestId('onb-finished')).toContainText('free diary mode'); await dual(o, '7-finished');
  // admin: price list stored for us; tokenised preview link works signed out, is noindex
  await ad.goto('/admin/setup'); await expect(ad.getByTestId('admin-price-list').first()).toContainText('TEST 24h £30, 48h £55');
  await ad.getByTestId('admin-venue').selectOption('900010'); await ad.getByTestId('admin-preview-make').click(); const url = await ad.getByTestId('admin-preview-url').innerText(); expect(url).toMatch(/\/preview\/[0-9a-f]{36}$/);
  const pv = await (await browser.newContext()).newPage(); const resp = await pv.goto(url); expect(resp?.headers()['x-robots-tag']).toContain('noindex');
  await expect(pv.getByTestId('preview-page')).toContainText('Big Pit'); await expect(pv.getByTestId('preview-policy')).toContainText('7 days'); await expect(pv.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await pv.screenshot({ path: SHOT('9-preview'), fullPage: true }); await pv.screenshot({ path: MS('9-preview'), fullPage: true });
  await pv.goto(url.replace(/[0-9a-f]{6}$/, '000000')); await expect(pv.getByTestId('preview-invalid')).toBeVisible();
  // diary on a phone: tap-a-day calendar per swim, Tonight / This weekend picks, a clash names the other booking (initials only)
  await o.goto('/dashboard'); await expect(o.getByTestId('diary-mode')).toBeVisible();
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/London' }); const plus = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  await o.getByTestId('diary-tonight').click(); await expect(o.getByTestId('diary-from')).toHaveValue(today); await expect(o.getByTestId('diary-to')).toHaveValue(plus(today, 1));
  await o.getByTestId('diary-weekend').click(); const wf = await o.getByTestId('diary-from').inputValue(); expect([5, 6]).toContain(new Date(wf + 'T12:00:00Z').getUTCDay());
  await o.getByTestId('dday-' + plus(today, 2)).click(); await o.getByTestId('dday-' + plus(today, 4)).click();
  await expect(o.getByTestId('diary-from')).toHaveValue(plus(today, 2)); await expect(o.getByTestId('diary-to')).toHaveValue(plus(today, 5)); await expect(o.getByTestId('dday-' + plus(today, 3))).toHaveAttribute('aria-pressed', 'true');
  await o.getByTestId('diary-card').scrollIntoViewIfNeeded(); await o.screenshot({ path: SHOT('8a-diary-calendar') }); await o.screenshot({ path: MS('8a-diary-calendar') });
  const d1 = fileDate('onb', Math.floor(Math.random() * 9)); const d2 = plus(d1, 2); const d3 = plus(d1, 1);
  await o.getByTestId('diary-from').fill(d1); await o.getByTestId('diary-to').fill(d2); await o.getByTestId('diary-name').fill('Test Caller'); await o.getByTestId('diary-paid').fill('20');
  await o.getByTestId('diary-add').click(); await expect(o.getByTestId('diary-msg')).toContainText('Added EC-'); await expect(o.getByTestId('dash-bookings')).toContainText('Test Caller (phone)');
  await o.getByTestId('diary-from').fill(d3); await o.getByTestId('diary-to').fill(d2); await o.getByTestId('diary-name').fill('Second Caller'); await o.getByTestId('diary-source').selectOption('cash');
  await o.getByTestId('diary-add').click(); await expect(o.getByTestId('diary-msg')).toHaveText(/^Can't add: that clashes with EC-\w+ \(T\.C\.\), /); await expect(o.getByTestId('diary-msg')).not.toContainText('Test Caller');
  await o.getByTestId('diary-card').scrollIntoViewIfNeeded(); await o.screenshot({ path: SHOT('8-diary-overlap') }); await o.screenshot({ path: MS('8-diary-overlap') });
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
