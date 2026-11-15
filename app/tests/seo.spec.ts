// SEO launch rules (TEST copy): default noindex, robots.txt disallows, no crawlable date links.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './helpers';
import { hrefHasBookingQuery } from '../../shared/src/seo';

const SHOT = (n: string) => path.join(__dirname, '..', 'shots', 'seo-' + n + '.png');
const BSHOT = (n: string) => path.join(__dirname, '..', 'shots', 'bookable-' + n + '.png');
const PAGES = ['/', '/venue/example-lakes-test', '/venue/example-lakes-test/book', '/map', '/login'];

test('X-Robots-Tag and meta robots are noindex,nofollow by default', async ({ page, request }) => {
  for (const p of PAGES) {
    const res = await request.get(p);
    expect(res.status(), p).toBeLessThan(400);
    const tag = (res.headers()['x-robots-tag'] || '').toLowerCase();
    expect(tag, p + ' X-Robots-Tag').toContain('noindex');
    expect(tag, p + ' X-Robots-Tag').toContain('nofollow');
  }
  await page.goto('/venue/example-lakes-test');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/i);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /nofollow/i);
  await expect(page.getByTestId('book-now')).toBeVisible();
  await page.screenshot({ path: SHOT('venue'), fullPage: true });
  await page.goto('/');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/i);
  await expect(page.getByTestId('filter-bookable')).toBeVisible();
  await page.screenshot({ path: SHOT('home'), fullPage: true });
});

test('robots.txt disallows checkout, account, api, waitlist, holds and date query URLs', async ({ request }) => {
  const res = await request.get('/robots.txt');
  expect(res.status()).toBe(200);
  const body = await res.text();
  for (const line of ['Disallow: /checkout', 'Disallow: /account', 'Disallow: /api', 'Disallow: /waitlist', 'Disallow: /holds', 'Disallow: /hold$', 'Disallow: /hold/']) {
    expect(body).toContain(line);
  }
  expect(body, 'bare /hold would also match /holds').not.toMatch(/^Disallow: \/hold$/m);
  expect(body).toMatch(/Disallow:\s+\/\*\?\*arrive=/);
  expect(body).toMatch(/Disallow:\s+\/\*\?\*nights=/);
  expect(body).toMatch(/Disallow:\s+\/\*\?\*swim=/);
});

test('public pages have no crawlable date or swim query links; Change dates uses a hash', async ({ page }) => {
  for (const p of ['/', '/venue/example-lakes-test', '/venue/example-lakes-test/book']) {
    await page.goto(p);
    const hrefs = await page.locator('a[href]').evaluateAll(els => els.map(e => (e as HTMLAnchorElement).getAttribute('href') || ''));
    const bad = hrefs.filter(h => hrefHasBookingQuery(h));
    expect(bad, p + ' crawlable date links').toEqual([]);
  }
  const src = fs.readFileSync(path.join(__dirname, '..', 'app', 'bookings', '[id]', 'page.tsx'), 'utf8');
  expect(src).not.toMatch(/book\?change=/);
  expect(src).toMatch(/book#arrive=/);
  await page.goto('/');
  await page.goto('/venue/example-lakes-test/book#arrive=2027-03-01&nights=2');
  await expect(page.getByTestId('arrive')).toHaveValue('2027-03-01');
  await expect(page.getByTestId('nights')).toHaveValue('2');
});

test('a directory venue points its canonical at the listing url, still noindex', async ({ page, request }) => {
  const r = await fetch(env.SUPABASE_URL + '/rest/v1/venues?is_test=eq.false&select=slug,data&limit=80', { headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY } });
  const rows = await r.json() as { slug: string; data?: { url?: string } }[];
  const hit = rows.find(v => typeof v.data?.url === 'string' && /^https?:\/\//.test(v.data.url));
  test.skip(!hit, 'no directory permalink in the TEST venues table');
  const res = await request.get('/venue/' + hit!.slug);
  expect((res.headers()['x-robots-tag'] || '').toLowerCase()).toContain('noindex');
  await page.goto('/venue/' + hit!.slug);
  const href = await page.locator('link[rel="canonical"]').getAttribute('href');
  expect(href).toBe(new URL(hit!.data!.url!).toString());
  await expect(page.locator('main')).not.toContainText('Loading…');
  await expect(page.locator('header.h')).not.toBeEmpty();
  await page.screenshot({ path: SHOT('canonical'), fullPage: true });
});

test('Bookable filter and Book by phone/email label (already built)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByTestId('filter-bookable')).toBeVisible();
  await expect(page.getByTestId('label-phone').first()).toHaveText('Book by phone/email');
  await page.screenshot({ path: BSHOT('off'), fullPage: true });
  await page.getByTestId('filter-bookable').click();
  await expect(page.getByTestId('list-count')).toContainText('bookable');
  await expect(page.getByTestId('label-phone')).toHaveCount(0);
  await page.screenshot({ path: BSHOT('on'), fullPage: true });
});
