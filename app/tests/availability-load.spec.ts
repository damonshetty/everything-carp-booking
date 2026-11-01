// S1 + S2 (review 72cfe73): loading state is announced politely, "Swims loaded" is announced, and a failed or >10 s
// first availability read shows "Couldn't check which swims are free" with a 44px Retry that recovers. Expo :8081 and Next :3100.
import { test, expect, Page } from '@playwright/test';
const N = 'http://localhost:3100', E = 'http://localhost:8081', SLUG = 'example-lakes-test';
const AV = '**/rest/v1/swim_availability*';
const url = { next: `${N}/venue/${SLUG}/book`, expo: `${E}/book/${SLUG}` };
// Expo tiles carry data-state; Next swim buttons are disabled unless free
const free = (p: Page) => p.url().startsWith(E) ? p.locator('[data-testid^="swim-"][data-state="free"]') : p.locator('button.swim[data-testid^="swim-"]:not([disabled])');
async function retryRecovers(p: Page) {
  const err = p.getByTestId('availability-error'); await expect(err).toContainText("Couldn't check which swims are free", { timeout: 15000 }); // the client may retry a network error itself; the 10 s cap still applies
  expect(await free(p).count(), 'nothing pickable while the read failed').toBe(0);
  const btn = p.getByTestId('availability-retry'); const box = (await btn.boundingBox())!; expect(box.height).toBeGreaterThanOrEqual(44); expect(box.width).toBeGreaterThanOrEqual(44);
  await p.unroute(AV); await btn.click();
  await expect(err).toHaveCount(0, { timeout: 15000 });
  await expect(p.locator('[data-testid="availability-status"], [data-testid="availability-announce"]').first()).toHaveText('Swims loaded');
  await expect.poll(() => free(p).count(), { timeout: 15000 }).toBeGreaterThan(0);
}
for (const app of ['next', 'expo'] as const) {
  test(`${app}: loading is announced politely, then "Swims loaded"`, async ({ page }) => {
    await page.route(AV, async r => { await new Promise(x => setTimeout(x, 2500)); await r.continue(); });
    await page.goto(url[app]);
    const live = app === 'next' ? page.getByTestId('availability-status') : page.getByTestId('checking-availability');
    await expect(live).toHaveAttribute('aria-live', 'polite'); if (app === 'next') await expect(live).toHaveAttribute('role', 'status');
    await expect(live).toContainText('Checking which swims are free');
    const done = app === 'next' ? page.getByTestId('availability-status') : page.getByTestId('availability-announce');
    await expect(done).toHaveText('Swims loaded', { timeout: 15000 }); await expect(done).toHaveAttribute('aria-live', 'polite');
  });
  test(`${app}: a failed availability request shows the error and Retry recovers`, async ({ page }) => {
    await page.route(AV, r => r.abort('failed')); await page.goto(url[app]); await retryRecovers(page);
  });
  test(`${app}: a request that never answers shows the error after 10 s and Retry recovers`, async ({ page }) => {
    test.setTimeout(60000); await page.route(AV, () => { /* never answer */ }); await page.goto(url[app]);
    await page.getByTestId('swim-map').first().or(page.getByTestId('checking-availability')).first().waitFor();
    await page.waitForTimeout(8000); await expect(page.getByTestId('availability-error')).toHaveCount(0); // not before ~10 s
    await expect(page.getByTestId('availability-error')).toBeVisible({ timeout: 6000 }); await retryRecovers(page);
  });
}
