// B2: an unknown venue slug is a real 404; a known one still loads.
import { test, expect } from '@playwright/test';
test('unknown venue slug returns 404, known slug 200', async ({ request }) => {
  expect((await request.get('/venue/no-such-venue-' + Date.now())).status()).toBe(404);
  expect((await request.get('/venue/example-lakes-test')).status()).toBe(200);
});
