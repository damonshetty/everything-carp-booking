// TEST-ONLY lazy Book now widget. Local demo page only; does not touch the live site.
import { test, expect } from '@playwright/test';
import path from 'node:path';

const SHOT = (n: string) => path.join(__dirname, '..', 'shots', 'widget-' + n + '.png');

test('demo page loads no iframe until Book now is clicked; Close returns focus', async ({ page, request }) => {
  expect((await request.get('/widget/demo.html')).status()).toBe(200);
  expect((await request.get('/widget/book-now.js')).status()).toBe(200);
  expect((await request.get('/widget/demo-plain.html')).status()).toBe(200);
  await page.goto('/widget/demo.html');
  const btn = page.getByTestId('ec-book-now');
  await expect(btn).toBeVisible();
  await expect(btn).toHaveAttribute('href', /\/venue\/example-lakes-test\/book/);
  await expect(btn).toHaveAttribute('aria-controls', 'ec-widget-panel');
  await expect(page.getByTestId('ec-widget-frame')).toHaveCount(0);
  await page.screenshot({ path: SHOT('idle'), fullPage: true });
  await btn.click();
  await expect(page).toHaveURL(/\/widget\/demo\.html/);
  const frame = page.getByTestId('ec-widget-frame');
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute('src', /\/venue\/example-lakes-test\/book/);
  await expect(frame).toHaveAttribute('title', 'Book a swim');
  await expect(page.getByTestId('ec-widget-frame-wrap')).toHaveAttribute('id', 'ec-widget-panel');
  await expect(frame).toHaveCSS('height', /^(640px|.*vh)/);
  const height = await frame.evaluate(el => getComputedStyle(el).height);
  const cap = await page.evaluate(() => Math.min(640, Math.round(window.innerHeight * 0.85)));
  expect(Math.round(parseFloat(height))).toBe(cap);
  await expect.poll(async () => page.evaluate(() => document.activeElement?.getAttribute('data-testid'))).toBe('ec-widget-frame');
  await page.screenshot({ path: SHOT('open'), fullPage: true });
  await page.getByTestId('ec-widget-close').click();
  await expect(frame).toHaveCount(0);
  await expect(btn).toBeFocused();
  await page.screenshot({ path: SHOT('closed'), fullPage: true });
});

test('without JavaScript, Book now is a real link to the book page', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('http://localhost:3100/widget/demo.html');
  const btn = page.getByTestId('ec-book-now');
  await expect(btn).toHaveAttribute('href', /\/venue\/example-lakes-test\/book/);
  await btn.click();
  await expect(page).toHaveURL(/\/venue\/example-lakes-test\/book/);
  await ctx.close();
});

test('plain demo has no widget script or iframe', async ({ page }) => {
  await page.goto('/widget/demo-plain.html');
  await expect(page.getByTestId('ec-plain-cta')).toBeVisible();
  await expect(page.locator('script[src*="book-now"]')).toHaveCount(0);
  await expect(page.getByTestId('ec-book-now')).toHaveCount(0);
  await expect(page.getByTestId('ec-widget-frame')).toHaveCount(0);
  await page.screenshot({ path: SHOT('plain'), fullPage: true });
});
