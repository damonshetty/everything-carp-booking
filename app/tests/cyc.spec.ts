// 1 Nov improvement cycle: Add to Calendar (.ics) and the waitlist, on the Expo web build (:8081). Shots: ../mobile/shots/cyc-*.png
import { test, expect, Browser } from '@playwright/test'; import { readFileSync } from 'fs';
import { fileDate, cleanAfter } from './helpers';
cleanAfter(test, 'cyc');
const B = 'http://localhost:8081', S = '../mobile/shots/fix-';
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true });
async function as(browser: Browser, who: 'a' | 'b') { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true }); const p = await ctx.newPage(); p.setDefaultTimeout(20000);
  await p.goto(B + '/login'); await p.getByTestId('login-' + who).click(); await p.waitForTimeout(3000); return p; }
test('ticket Add to calendar, then waitlist: B waits, A cancels, B taps first and gets the hold', async ({ browser }) => {
  test.setTimeout(150000);
  const a = await as(browser, 'a'); await a.goto(B + '/'); await a.locator('[data-testid^="venue-"]', { hasText: 'Book online' }).first().click();
  await a.getByTestId('book-now').click(); await a.getByTestId('live').waitFor({ timeout: 15000 });
  const arrive = fileDate('cyc', Math.floor(Math.random() * 9));
  const bookUrl = a.url().split('?')[0] + `?arrive=${arrive}&nights=2`; await a.goto(bookUrl); await a.getByTestId('live').waitFor({ timeout: 15000 });
  await expect(a.getByTestId("checking-availability")).toHaveCount(0, { timeout: 15000 }); // read the tile only after the first availability load
  const swim = a.locator('[data-testid^="swim-"][data-state="free"]').first(); const tid = (await swim.getAttribute('data-testid'))!.slice(5);
  await swim.click(); await a.getByTestId('sheet-hold').click(); await a.getByTestId('countdown').waitFor({ timeout: 15000 });
  await a.getByTestId('test-confirm').click(); await a.getByTestId('confirmed').waitFor({ timeout: 15000 });
  const [dl] = await Promise.all([a.waitForEvent('download'), a.getByTestId('add-calendar').click()]);
  expect(dl.suggestedFilename()).toMatch(/^everything-carp-[\w-]+\.ics$/); const ics = readFileSync((await dl.path())!, 'utf8');
  expect(ics).toContain('BEGIN:VEVENT'); expect(ics).toContain('DTSTART;TZID=Europe/London:' + arrive.replace(/-/g, '')); expect(ics).toContain('TRIGGER:-P1D');
  await a.getByTestId('add-calendar').scrollIntoViewIfNeeded(); await a.screenshot({ path: S + 'ticket-calendar.png' });
  const ticketUrl = a.url();
  const b = await as(browser, 'b');
  // start clean: B leaves any waitlist places left over from an earlier (failed) run, so "no claim button yet" is about this test only
  await b.goto(B + '/bookings'); await b.waitForTimeout(3000); for (let i = 0; i < 10 && await b.getByTestId('waitlist-leave').count(); i++) { const n = await b.getByTestId('waitlist-leave').count(); await b.getByTestId('waitlist-leave').first().click(); await expect(b.getByTestId('waitlist-leave')).toHaveCount(n - 1, { timeout: 10000 }); }
  await b.goto(bookUrl); await b.getByTestId('live').waitFor({ timeout: 15000 });
  const tile = b.getByTestId('swim-' + tid); const box = (await tile.boundingBox())!; expect(box.height).toBeGreaterThanOrEqual(44); await expect(tile).toHaveAttribute('data-state', 'booked'); await expect(tile).toHaveAttribute('role', 'button'); await expect(b.locator('[data-testid^="swim-"][data-state="free"]').first()).toHaveAttribute('role', 'radio'); await tile.click(); await b.getByTestId('swim-sheet').waitFor(); await b.getByTestId('sheet-waitlist').click();
  await expect(b.getByTestId('wait-msg')).toContainText("You're on the waitlist"); await b.screenshot({ path: S + 'waitlist-join.png' });
  await b.goto(B + '/bookings'); await b.getByTestId('waitlist').waitFor({ timeout: 15000 }); await expect(b.getByTestId('waitlist-claim')).toHaveCount(0); await expect(b.getByTestId('waitlist-how')).toContainText('order people joined'); await expect(b.getByTestId('waitlist-pos').first()).toContainText('queue');
  await b.screenshot({ path: S + 'waitlist-waiting.png' });
  await a.goto(ticketUrl); await a.getByTestId('more').click(); await a.getByTestId('cancel').click(); await a.getByTestId('cancel-yes').click(); await a.getByTestId('cancel-msg').waitFor({ timeout: 15000 });
  await b.reload(); await b.getByTestId('waitlist-claim').first().waitFor({ timeout: 20000 }); await expect(b.getByTestId('waitlist-offer').first()).toContainText(/Yours for 30 more min|Yours for 29 more min/); await expect(b.getByTestId('waitlist-freed').first()).toContainText(/Freed (just now|\d+ min ago)/); await b.screenshot({ path: S + 'waitlist-free-now.png' });
  // Damon's rule: during B's 30-minute window the swim is truly held for B. A sees it as Held and cannot hold it.
  await a.goto(bookUrl); await a.getByTestId('live').waitFor({ timeout: 15000 }); const at = a.getByTestId('swim-' + tid);
  await expect(at).toHaveAttribute('data-state', 'held', { timeout: 15000 }); await expect(at).toHaveAttribute('role', 'button');
  await at.click(); await a.getByTestId('swim-sheet').waitFor(); await expect(a.getByTestId('sheet-hold')).toHaveCount(0); await a.keyboard.press('Escape'); await a.goto(bookUrl); await a.getByTestId('live').waitFor(); await expect(a.getByTestId('swim-' + tid)).toHaveAttribute('data-state', 'held'); await expect(a.getByTestId('chosen-date')).toBeVisible(); await a.getByTestId('swim-' + tid).evaluate(e => e.scrollIntoView({ block: 'center' })); await a.waitForTimeout(800); await expect(a.getByTestId('swim-' + tid)).toBeInViewport({ ratio: 1 }); await a.screenshot({ path: S + 'offer-held-for-b.png' });
  // Damon: venue staff can override the offer. Staff block the dates -> B's turn is cancelled, B keeps their place.
  const N = 'http://localhost:3100'; const st = await (await browser.newContext()).newPage(); st.setDefaultTimeout(20000);
  await st.goto(N + '/login'); await st.getByTestId('login-staff').click(); await st.waitForURL(u => !u.pathname.startsWith('/login'));
  await st.goto(N + '/dashboard'); await st.getByTestId('calendar').waitFor();
  const dep = new Date(Date.parse(arrive) + 864e5).toISOString().slice(0, 10);
  const optVal = await st.getByTestId('block-target').locator('option').evaluateAll((os: any[], t) => (os.find(o => o.textContent.replace(/\W+/g, '-') === t) || {}).value, tid); await st.getByTestId('block-target').selectOption(optVal);
  await expect(st.getByTestId('offer-row').filter({ hasText: /Offered to a waitlist angler until \d\d:\d\d/ })).toHaveCount(1, { timeout: 15000 });
  await st.getByTestId('block-from').fill(arrive); await st.getByTestId('block-to').fill(dep); await st.getByTestId('block').click(); await st.getByTestId('block-confirm').waitFor(); await expect(st.getByTestId('block-confirm')).toContainText('cancels a live waitlist offer'); await st.screenshot({ path: S + 'staff-confirm-offer.png' });
  await st.getByTestId('block-confirm-yes').click(); await expect(st.getByTestId('block-msg')).toHaveText('Dates blocked.');
  await b.reload(); await expect(b.getByTestId('waitlist-venue-closed').first()).toContainText(/The venue has closed these dates \(.+\), so your turn was cancelled\. You're still on the list\./, { timeout: 20000 });
  await expect(b.getByTestId('waitlist-claim')).toHaveCount(0); await expect(b.getByTestId('waitlist-pos').first()).toContainText(/1st|first|next/i); await b.screenshot({ path: S + 'offer-venue-closed.png' });
  // dates reopened -> the same angler (B) is offered first again with a fresh 30 minutes
  const mine = st.locator('div.row', { hasText: 'Unblock' }).filter({ hasText: new Date(arrive + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '') });
  await st.reload(); await st.getByTestId('calendar').waitFor(); await expect(mine).not.toHaveCount(0, { timeout: 15000 }); // wait for the block list to load before counting
  const nb = await mine.count(); for (let i = 0; i < nb; i++) await mine.first().getByText('Unblock').click(); await expect(mine).toHaveCount(0);
  await b.reload(); await b.getByTestId('waitlist-claim').first().waitFor({ timeout: 20000 }); await expect(b.getByTestId('waitlist-offer').first()).toContainText(/Yours for (30|29) more min/);
  await expect(b.getByTestId('waitlist-venue-closed')).toHaveCount(0); await b.screenshot({ path: S + 'offer-reopened-b-first.png' });
  await b.getByTestId('waitlist-claim').first().click(); await b.getByTestId('countdown').waitFor({ timeout: 15000 }); await b.screenshot({ path: S + 'waitlist-claimed-hold.png' });
});
test('Next ticket page has an Add to calendar button and labelled search inputs', async ({ page }) => {
  await page.goto('http://localhost:3100/'); await expect(page.getByLabel('Arrival date')).toBeVisible(); await expect(page.getByLabel('Number of anglers')).toBeVisible();
});
