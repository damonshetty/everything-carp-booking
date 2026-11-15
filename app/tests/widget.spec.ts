// TEST-ONLY lazy Book now widget. Local demo page only; does not touch the live site.
import { test, expect } from '@playwright/test';
import path from 'node:path';

const SHOT = (n: string) => path.join(__dirname, '..', 'shots', 'widget-' + n + '.png');

test('demo page loads no iframe until Book now is clicked', async ({ page, request }) => {
  expect((await request.get('/widget/demo.html')).status()).toBe(200);
  expect((await request.get('/widget/book-now.js')).status()).toBe(200);
  expect((await request.get('/widget/demo-plain.html')).status()).toBe(200);
  await page.goto('/widget/demo.html');
  await expect(page.getByTestId('ec-book-now')).toBeVisible();
  await expect(page.getByTestId('ec-widget-frame')).toHaveCount(0);
  await page.screenshot({ path: SHOT('idle'), fullPage: true });
  await page.getByTestId('ec-book-now').click();
  const frame = page.getByTestId('ec-widget-frame');
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute('src', /\/venue\/example-lakes-test\/book/);
  await expect(frame).toHaveAttribute('title', 'Book a swim');
  await page.screenshot({ path: SHOT('open'), fullPage: true });
});

test('plain demo has no widget script or iframe', async ({ page }) => {
  await page.goto('/widget/demo-plain.html');
  await expect(page.getByTestId('ec-plain-cta')).toBeVisible();
  await expect(page.locator('script[src*="book-now"]')).toHaveCount(0);
  await expect(page.getByTestId('ec-book-now')).toHaveCount(0);
  await expect(page.getByTestId('ec-widget-frame')).toHaveCount(0);
  await page.screenshot({ path: SHOT('plain'), fullPage: true });
});
