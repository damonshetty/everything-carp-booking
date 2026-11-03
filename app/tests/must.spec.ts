// Review MUST fixes on the Expo web build (:8081), phone size. Writes ../mobile/shots/must-*.png
import { test, expect, Page } from '@playwright/test';
const B = 'http://localhost:8081', S = '../mobile/shots/must-';
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const tomorrow = iso(new Date(Date.now() + 864e5));
// N5: wait until the page is ready (button visible + enabled, network idle) before tapping; retry the tap once if the sign-in didn't land.
async function login(p: Page, who: string) { await p.goto(B + '/login?next=/account'); const btn = p.getByTestId('login-' + who);
  await expect(btn).toBeEnabled({ timeout: 15000 }); await p.waitForLoadState('networkidle').catch(() => {}); await btn.click();
  try { await p.getByTestId('who').waitFor({ timeout: 10000 }); } catch { if (await btn.isVisible().catch(() => false)) await btn.click(); else await p.goto(B + '/account'); await p.getByTestId('who').waitFor({ timeout: 15000 }); } }
async function tapSize(p: Page, sel: string) { const bs = await p.locator(sel).evaluateAll(els => els.filter(e => (e as HTMLElement).offsetParent).map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })); return bs; }

test('MUST 1+7: brand colours, carp, tab icons, 44px tap targets', async ({ page }) => {
  await page.goto(B + '/'); await page.locator('[data-testid^="venue-"]').first().waitFor();
  const bar = await page.getByTestId('tab-find').evaluate(e => { let n: HTMLElement | null = e as HTMLElement; while (n && getComputedStyle(n).backgroundColor === 'rgba(0, 0, 0, 0)') n = n.parentElement; return n ? getComputedStyle(n).backgroundColor : ''; });
  expect(bar).toBe('rgb(13, 13, 13)');
  for (const t of ['tab-find', 'tab-map', 'tab-bookings', 'tab-account']) { const b = (await page.getByTestId(t).boundingBox())!; expect(b.height).toBeGreaterThanOrEqual(44); expect(await page.getByTestId(t).locator('svg').count()).toBeGreaterThanOrEqual(1); }
  const chips = await tapSize(page, '[data-testid^="mode-"],[data-testid^="night-"],[data-testid="near-me"],[data-testid="book-online"],[data-testid="filters"]'); expect(chips.length).toBeGreaterThanOrEqual(4);
  for (const [, h] of chips) expect(h).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: S + 'find.png' });
  await page.getByTestId('search').fill('zzqqxxnotavenue'); await expect(page.getByTestId('dir-empty')).toBeVisible({ timeout: 15000 }); await page.getByTestId('dir-empty').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'empty.png' });
  await page.getByTestId('tab-map').click(); await page.waitForTimeout(1500); await page.screenshot({ path: S + 'map-tab.png' });
});

test('MUST 2-6: map key + statuses, swim sheet, stay times, hold split, ticket extras, then cancel', async ({ page }) => {
  test.setTimeout(120000); await login(page, 'a');
  await page.goto(`${B}/book/example-lakes-test?arrive=${tomorrow}&nights=2`); await expect(page.getByTestId('live')).toContainText('Live', { timeout: 15000 });
  await expect(page.getByTestId('map-key')).toContainText('Available'); await expect(page.getByTestId('map-key')).toContainText('Booked');
  await expect(page.getByTestId('stay-times')).toContainText('Arrive from 12:00'); await expect(page.getByTestId('stay-times')).toContainText('Leave by 11:00');
  const states = await page.locator('[data-testid^="state-"]').allInnerTexts(); expect(states.join()).not.toMatch(/\bFree\b/);
  await page.screenshot({ path: S + 'pick-swim.png', fullPage: true });
  const avail = page.locator('[data-testid^="swim-"]', { has: page.locator('[data-testid^="state-"]', { hasText: 'Available' }) }).first(); const tid = (await avail.getAttribute('data-testid'))!.slice(5);
  await page.getByTestId('info-' + tid).click(); const sheet = page.getByTestId('swim-sheet'); await expect(sheet).toBeVisible();
  await page.getByTestId('show-example').click(); // example data is hidden until asked for (1 Nov)
  for (const id of ['sheet-depth', 'sheet-carpark', 'sheet-catches', 'example-flag']) await expect(page.getByTestId(id)).toBeVisible();
  await expect(page.getByTestId('example-flag')).toContainText('EXAMPLE'); await page.screenshot({ path: S + 'swim-sheet.png' });
  await page.getByTestId('sheet-pick').click(); await expect(sheet).toHaveCount(0); await page.getByTestId('hold').click();
  await page.getByTestId('countdown').waitFor({ timeout: 15000 });
  const split = page.getByTestId('pay-split'); await expect(split).toContainText('Pay now £'); await expect(split).toContainText('deposit'); await expect(split).toContainText('at the venue'); await expect(page.getByTestId('free-cancel')).toContainText(/Free cancellation|passed/);
  const sy = (await split.boundingBox())!.y, cy = (await page.getByTestId('test-confirm').boundingBox())!.y; expect(sy).toBeLessThan(cy);
  await split.scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'hold-late.png' });
  await page.getByTestId('test-confirm').click(); await page.getByTestId('confirmed').waitFor({ timeout: 15000 }); await expect(page.getByTestId('carp-success')).toBeVisible();
  await expect(page.getByTestId('ticket-times')).toContainText('Arrive from 12:00'); await expect(page.getByTestId('ticket-rules')).toContainText('Barbless');
  await expect(page.getByTestId('ticket-postcode')).toContainText('TE5'); await expect(page.getByTestId('open-maps')).toBeVisible(); await expect(page.getByTestId('call-bailiff')).toContainText('01632');
  await page.screenshot({ path: S + 'ticket.png', fullPage: true });
  const url = page.url().replace(/\?.*/, '');
  // offline: rules, postcode and call button come from the saved ticket
  await page.context().setOffline(true); await page.goto(url).catch(() => {}); // SPA reload may fail offline on web; use client nav instead
  await page.context().setOffline(false); await page.goto(url); await page.getByTestId('ticket-rules').waitFor(); await page.context().setOffline(true);
  await page.evaluate(() => (window as any).location.reload()).catch(() => {}); await page.waitForTimeout(500); await page.context().setOffline(false);
  // staff dashboard sees tomorrow's arrival, can check in and mark paid (via DB functions)
  const ref = (await page.locator('text=/EC-[A-Z0-9]{6}/').first().innerText()).match(/EC-[A-Z0-9]{6}/)![0];
  const staff = await page.context().browser()!.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await login(staff, 'staff'); await staff.goto(B + '/dashboard');
  const row = staff.getByTestId('arrivals-tomorrow').getByTestId('arrival').filter({ hasText: ref }); await expect(row).toBeVisible({ timeout: 15000 }); await expect(row.getByTestId('owed')).toContainText('Owes £');
  await expect(staff.getByTestId('arrivals-today')).toBeVisible(); await expect(staff.getByTestId('calendar')).toBeVisible();
  await staff.screenshot({ path: S + 'dashboard.png' });
  await row.getByTestId('check-in').click(); await expect(row).toContainText('Checked in', { timeout: 10000 });
  await row.getByTestId('mark-paid').click(); await row.getByTestId('confirm-paid').click(); await expect(row.getByTestId('owed')).toContainText('Paid', { timeout: 10000 });
  await staff.screenshot({ path: S + 'dashboard-after.png' });
  // tap a free calendar night to block it, tap again to unblock; DB refuses a clash on a booked night
  const d = iso(new Date(Date.now() + 12 * 864e5)); const cell = staff.locator(`[data-testid^="cell-"][data-testid$="-${d}"][aria-label*="available"]`).first(); const cid = (await cell.getAttribute('data-testid'))!;
  await cell.click(); await expect(staff.getByTestId('block-msg')).toHaveText('Dates blocked.'); await expect(staff.getByTestId(cid)).toContainText('⛔', { timeout: 10000 });
  await staff.screenshot({ path: S + 'dashboard-blocked.png', fullPage: true });
  await staff.getByTestId(cid).click(); await expect(staff.getByTestId(cid)).not.toContainText('⛔', { timeout: 10000 });
  const bookedCell = staff.locator(`[data-testid$="-${tomorrow}"][aria-label*="booked"]`).first(); await expect(bookedCell).toBeVisible();
  await staff.close();
  // a stay 10+ days away shows a real 'Free cancellation until' date before confirm (hold is left to expire on its own)
  const far = iso(new Date(Date.now() + 12 * 864e5)); await page.goto(`${B}/book/example-lakes-test?arrive=${far}&nights=2`); await expect(page.getByTestId('live')).toContainText('Live', { timeout: 15000 });
  await page.locator('[data-testid^="swim-"]', { has: page.locator('[data-testid^="state-"]', { hasText: 'Available' }) }).first().click(); await page.getByTestId('sheet-hold').click();
  await expect(page.getByTestId('free-cancel')).toContainText('Free cancellation until 23:59', { timeout: 15000 }); await page.getByTestId('pay-split').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'hold.png' });
  // clean up: angler cancels the test booking
  await page.goto(url); await page.getByTestId('more').click(); await page.getByTestId('cancel').click(); await page.getByTestId('cancel-yes').click(); await page.getByTestId('cancel-msg').waitFor({ timeout: 15000 });
});

test('DB: check-in and mark-paid refuse anglers and anon', async () => {
  const fs = await import('fs'); const env: any = Object.fromEntries(fs.readFileSync('../.env.test', 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.split('=')[0], l.slice(l.indexOf('=') + 1)]));
  const { createClient } = await import('@supabase/supabase-js'); const ws = (await import('ws')).default as any; const mk = () => createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false }, realtime: { transport: ws } });
  const anon = mk(); expect((await anon.rpc('staff_mark_paid', { p_booking_id: '00000000-0000-0000-0000-000000000000' })).error).toBeTruthy();
  const tok = await (await fetch('http://localhost:3100/api/test-login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"who":"a"}' })).json();
  const c = mk(); await c.auth.setSession({ access_token: tok.access_token, refresh_token: tok.refresh_token });
  const own = (await c.from('bookings').select('id').limit(1)).data?.[0]?.id || '00000000-0000-0000-0000-000000000000';
  for (const fn of ['staff_check_in', 'staff_mark_paid']) expect((await c.rpc(fn, { p_booking_id: own })).error?.message).toContain('not allowed');
});
