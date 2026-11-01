import { test, expect } from '@playwright/test';
const S = '../mobile/shots/search-';
test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, geolocation: { latitude: 53.39, longitude: -2.59 }, permissions: ['geolocation'] });
const cases: [string, string, RegExp][] = [['warington', 'Warington', /Warrington/], ['kent', 'Kent', /Kent/], ['wa1', 'WA1', /near WA1/], ['nothern-ireland', 'Nothern Ireland', /Northern Ireland|County/]];
test('mobile app search + map', async ({ page }) => {
  await page.goto('http://localhost:8081/'); await page.getByTestId('dir-count').filter({ hasText: /1,076 venues/ }).waitFor({ timeout: 20000 });
  await page.screenshot({ path: S + 'app-00-all.png' });
  for (const [n, q, re] of cases) { await page.getByTestId('search').fill(q); await page.waitForTimeout(400);
    await page.getByTestId('dir-count').filter({ hasText: /\d venues?/ }).waitFor(); await expect(page.locator('[data-testid^="dir-"]').nth(3)).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(600); await expect(page.locator('body')).toContainText(re);
    await page.getByTestId('dir-count').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'app-' + n + '.png' }); console.log(n, await page.getByTestId('dir-count').innerText()); }
  await page.getByTestId('search').fill(''); await page.getByTestId('near-me').click(); await page.getByTestId('dir-count').filter({ hasText: /near your location/ }).waitFor({ timeout: 15000 });
  await page.waitForTimeout(500); await page.getByTestId('dir-count').scrollIntoViewIfNeeded(); await page.screenshot({ path: S + 'app-near-me.png' }); console.log('near', await page.getByTestId('dir-count').innerText());
  await page.locator('[data-testid^="dir-"]').nth(2).click(); await page.waitForTimeout(2500); await expect(page.locator('body')).toContainText(/Open full listing/); await page.screenshot({ path: S + 'app-venue.png' });
  await page.goto('http://localhost:8081/map'); await page.getByTestId('map-fallback').filter({ hasText: /1,080 venues/ }).waitFor({ timeout: 20000 }); await page.waitForTimeout(800); await page.screenshot({ path: S + 'app-map.png' });
});
test('web app search + map', async ({ page }) => {
  await page.goto('http://localhost:3100/'); await page.getByTestId('dir-count').filter({ hasText: /1,076/ }).waitFor({ timeout: 20000 });
  for (const [n, q, re] of cases) { await page.getByTestId('search').fill(q); await page.getByTestId('dir-count').filter({ hasText: /\d venues?/ }).waitFor(); await page.waitForTimeout(900); await expect(page.locator('main')).toContainText(re);
    await page.screenshot({ path: S + 'web-' + n + '.png' }); console.log('web', n, await page.getByTestId('dir-count').innerText()); }
  await page.goto('http://localhost:3100/map'); await page.getByTestId('map').filter({ hasText: /1,080 venues/ }).waitFor({ timeout: 20000 }); await page.screenshot({ path: S + 'web-map.png', fullPage: true });
  await page.getByTestId('cluster').first().click(); await page.waitForTimeout(500); await page.screenshot({ path: S + 'web-map-zoom.png', fullPage: true });
});
