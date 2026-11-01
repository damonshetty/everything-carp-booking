// Re-review gaps (MUST round 2). Writes ../mobile/shots/must2-*.png
import { test, expect, Page } from '@playwright/test';
const B = 'http://localhost:8081', S = '../mobile/shots/must2-';
const PH = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
test.use(PH);
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const tomorrow = iso(new Date(Date.now() + 864e5));
async function login(p: Page, who: string) { await p.goto(B + '/login?next=/account'); await p.getByTestId('login-' + who).click(); await p.getByTestId('who').waitFor({ timeout: 15000 }); }
function ratio(a: string, b: string) { const L = (c: string) => { const v = c.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number).map(x => x / 255).map(x => x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const [x, y] = [L(a), L(b)].sort((m, n) => m - n); return (y + 0.05) / (x + 0.05); }
async function colours(p: Page, testID: string) { return p.getByTestId(testID).first().evaluate(e => { const t = (e.querySelector('div[dir], span, div') && e.textContent ? (function f(n: Element): Element { const k = Array.from(n.children).find(c => c.textContent?.trim()); return k ? f(k) : n; })(e) : e) as HTMLElement;
  let n: HTMLElement | null = e as HTMLElement; while (n && getComputedStyle(n).backgroundColor === 'rgba(0, 0, 0, 0)') n = n.parentElement; return [getComputedStyle(t).color, n ? getComputedStyle(n).backgroundColor : 'rgb(255, 255, 255)']; }); }

test('preview :8090 nav is black and gold with mascot, 44px links', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 }); await page.goto('http://localhost:8090/');
  const side = await page.locator('.side').evaluate(e => getComputedStyle(e).backgroundColor); expect(side).toBe('rgb(13, 13, 13)');
  await expect(page.locator('.brand img')).toBeVisible(); expect(await page.locator('.brand img').evaluate(i => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const links = page.locator('nav a'); expect(await links.count()).toBe(6);
  for (const b of await links.evaluateAll(as => as.map(a => a.getBoundingClientRect().height))) expect(b).toBeGreaterThanOrEqual(44);
  expect(await links.nth(1).evaluate(a => getComputedStyle(a).color)).toBe('rgb(242, 182, 50)');
  await page.waitForTimeout(1500); await page.screenshot({ path: S + 'preview-8090.png' });
});

test('"Available swims for your dates" on :8081 and :3100', async ({ page }) => {
  await page.goto(B + '/'); await expect(page.getByTestId('dates-toggle')).toContainText('Available swims for your dates'); await expect(page.locator('body')).not.toContainText('Free swims');
  await page.screenshot({ path: S + 'available-8081.png' });
  await page.goto('http://localhost:3100/'); await expect(page.locator('body')).toContainText('Available swims for your dates'); await expect(page.locator('body')).not.toContainText('Free swims');
  await page.screenshot({ path: S + 'available-3100.png' });
});

test('hint, scroll cues, ticket full page, dashboard undo + confirm, contrast', async ({ page, browser }) => {
  test.setTimeout(150000); await login(page, 'a');
  await page.goto(`${B}/book/example-lakes-test?arrive=${tomorrow}&nights=2`); await expect(page.getByTestId('live')).toContainText('Live', { timeout: 15000 });
  // 6: disabled Pick a swim carries a hint
  await expect(page.getByTestId('hold')).toContainText('Pick a swim'); await expect(page.getByTestId('pick-hint')).toHaveText(/Tap a swim first/);
  // 5: picker date row has a scroll cue at 390px
  await expect(page.getByTestId('dates-cue').first()).toBeVisible();
  // 7: disabled button contrast
  const [hf, hb] = await colours(page, 'hold'); const rHold = ratio(hf, hb); expect(rHold).toBeGreaterThanOrEqual(4.5);
  await page.getByTestId('hold').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'pick-hint.png' });
  await page.getByTestId('dates-cue').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'picker-scroll-cue.png' });
  const avail = page.locator('[data-testid^="swim-"]', { has: page.locator('[data-testid^="state-"]', { hasText: 'Available' }) }).first(); const tid = (await avail.getAttribute('data-testid'))!.slice(5);
  await page.getByTestId('info-' + tid).click(); await page.getByTestId('show-example').click(); const [ef, eb] = await colours(page, 'example-flag'); const rEx = ratio(ef, eb); expect(rEx).toBeGreaterThanOrEqual(4.5);
  await page.getByTestId('sheet-pick').click(); await expect(page.getByTestId('pick-hint')).toHaveCount(0); await page.getByTestId('hold').click();
  await page.getByTestId('test-confirm').click(); await page.getByTestId('confirmed').waitFor({ timeout: 15000 });
  for (const id of ['ticket-rules', 'ticket-getting-there', 'ticket-postcode', 'open-maps', 'call-bailiff']) await expect(page.getByTestId(id)).toBeVisible();
  // 3: full-page ticket: the app scrolls inside its own view, so grow the window to the whole ticket height
  const h = await page.evaluate(() => Math.max(...Array.from(document.querySelectorAll('div')).map(d => d.scrollHeight)));
  await page.setViewportSize({ width: 390, height: Math.min(h + 140, 4000) }); await page.waitForTimeout(500); await page.screenshot({ path: S + 'ticket-full.png', fullPage: true }); await page.setViewportSize({ width: 390, height: 844 });
  const url = page.url().replace(/\?.*/, ''); const ref = (await page.locator('text=/EC-[A-Z0-9]{6}/').first().innerText()).match(/EC-[A-Z0-9]{6}/)![0];
  // 4: dashboard undo + confirm
  const staff = await browser.newPage(PH); await login(staff, 'staff'); await staff.goto(B + '/dashboard');
  const row = staff.getByTestId('arrivals-tomorrow').getByTestId('arrival').filter({ hasText: ref }); await expect(row).toBeVisible({ timeout: 15000 });
  const [of, ob] = await colours(staff, 'owed'); const rOwe = ratio(of, ob); expect(rOwe).toBeGreaterThanOrEqual(4.5);
  await expect(staff.getByTestId('calendar-cue')).toBeVisible(); await staff.getByTestId('calendar').scrollIntoViewIfNeeded(); await staff.screenshot({ path: S + 'dashboard-scroll-cue.png' });
  await row.getByTestId('check-in').click(); await expect(row).toContainText('Checked in', { timeout: 10000 }); await row.getByTestId('undo-check-in').click(); await expect(row).not.toContainText('Checked in', { timeout: 10000 }); await row.getByTestId('check-in').click(); await expect(row.getByTestId('undo-check-in')).toBeVisible({ timeout: 10000 });
  await row.getByTestId('mark-paid').click(); await expect(row.getByTestId('confirm-paid-box')).toContainText('Mark £'); await row.scrollIntoViewIfNeeded(); await staff.screenshot({ path: S + 'confirm-paid.png' });
  await row.getByTestId('cancel-paid').click(); await expect(row.getByTestId('owed')).toContainText('Owes £');
  await row.getByTestId('mark-paid').click(); await row.getByTestId('confirm-paid').click(); await expect(row.getByTestId('owed')).toContainText('Paid', { timeout: 10000 });
  await row.scrollIntoViewIfNeeded(); await staff.screenshot({ path: S + 'undo-buttons.png' });
  await row.getByTestId('undo-paid').click(); await expect(row.getByTestId('owed')).toContainText('Owes £', { timeout: 10000 });
  // disabled Mini contrast (Paid in full state after marking again)
  await row.getByTestId('mark-paid').click(); await row.getByTestId('confirm-paid').click(); await expect(row.getByTestId('undo-paid')).toBeVisible({ timeout: 10000 });
  console.log('CONTRAST', JSON.stringify({ disabledButton: rHold.toFixed(2), exampleBanner: rEx.toFixed(2), owes: rOwe.toFixed(2) }));
  await staff.close();
  await page.goto(url); await page.getByTestId('more').click(); await page.getByTestId('cancel').click(); await expect(page.getByTestId('refund')).toContainText('£'); await page.getByTestId('cancel-yes').click(); await page.getByTestId('cancel-msg').waitFor({ timeout: 15000 });
});

test('DB: undo functions refuse anon', async () => {
  const env = Object.fromEntries(require('fs').readFileSync('../.env.test', 'utf8').split('\n').filter((l: string) => l.includes('=')).map((l: string) => [l.split('=')[0].trim(), l.slice(l.indexOf('=') + 1).trim()]));
  const url = env.SUPABASE_URL || env.EXPO_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL, key = env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || env.EXPO_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  for (const fn of ['staff_undo_check_in', 'staff_undo_mark_paid']) { const r = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_booking_id: '00000000-0000-0000-0000-000000000000' }) }); expect(r.ok).toBe(false); }
});
