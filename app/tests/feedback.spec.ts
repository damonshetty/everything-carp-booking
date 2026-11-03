import { test, expect } from '@playwright/test'; import path from 'node:path'; import { userPage, env } from './helpers';
// Pilot feedback form (Venue Growth #6, TEST): web dashboard + Expo web, RLS and guard checks. Nothing is sent anywhere.
const SHOT = (n: string) => path.join(__dirname, '..', 'shots', 'fb-' + n + '.png'); const MSHOT = (n: string) => path.join(__dirname, '..', '..', 'mobile', 'shots', 'fb-' + n + '.png');
const tok = async (who: string) => (await (await fetch('http://localhost:3100/api/test-login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ who }) })).json()).access_token as string;
const api = (p: string, t: string | null, body?: any) => fetch(env.SUPABASE_URL + p, { method: body ? 'POST' : 'GET', headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, authorization: 'Bearer ' + (t ?? env.SUPABASE_PUBLISHABLE_KEY), 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
const staffVenue = async (t: string) => (await (await api('/rest/v1/venue_staff?select=venue_id', t)).json())[0].venue_id as number;

test('web: staff send pilot feedback from the dashboard', async ({ browser }) => {
  test.setTimeout(90000); const p = await userPage(browser, 'staff'); await p.goto('/dashboard');
  const card = p.getByTestId('fb-card'); await card.scrollIntoViewIfNeeded(); await expect(card).toContainText('How are we doing?'); await expect(card).toContainText('Only the Everything Carp team sees your answers');
  await p.getByTestId('fb-send').click(); await expect(p.getByTestId('fb-msg')).toContainText('1 to 5');
  { const m = (await p.getByTestId('fb-msg').boundingBox())!; const nav = await p.evaluate(() => document.querySelector('nav.tabs')!.getBoundingClientRect().top); expect(m.y + m.height, 'error above the tab bar').toBeLessThanOrEqual(nav); }
  await p.screenshot({ path: SHOT('web-error') });
  await p.getByTestId('fb-ease-4').check(); await expect(p.getByTestId('fb-ease-4')).toBeChecked();
  await p.getByTestId('fb-ease-4').press('ArrowRight'); await expect(p.getByTestId('fb-ease-5')).toBeChecked(); await p.getByTestId('fb-ease-4').check(); // N4: native radios, arrow keys work
  await p.getByTestId('fb-send').click(); await expect(p.getByTestId('fb-msg')).toContainText('recommend');
  const note = 'PW web ' + Date.now();
  await p.getByTestId('fb-confusing').fill('Prices step took a minute to find'); await p.getByTestId('fb-missing').fill('Season tickets'); await p.getByTestId('fb-rec-yes').check(); await p.getByTestId('fb-comments').fill(note);
  await card.screenshot({ path: SHOT('web-filled') });
  for (const w of [320, 1366]) { await p.setViewportSize({ width: w, height: 900 }); await card.scrollIntoViewIfNeeded();
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); expect(ov, 'no sideways scroll at ' + w).toBeLessThanOrEqual(0);
    const cb = (await card.boundingBox())!; for (const t of ['fb-ease-5', 'fb-rec-no']) { const lb = (await p.getByTestId(t).locator('xpath=..').boundingBox())!; expect(lb.x + lb.width, t + ' inside card at ' + w).toBeLessThanOrEqual(cb.x + cb.width); expect(lb.x).toBeGreaterThanOrEqual(cb.x); }
    await card.screenshot({ path: SHOT('web-' + w) }); } await p.setViewportSize({ width: 390, height: 844 });
  await p.getByTestId('fb-send').click(); await expect(p.getByTestId('fb-msg')).toContainText('Thanks. Your feedback is saved.');
  await card.screenshot({ path: SHOT('web-thanks') });
  const st = await tok('staff'); const vid = await staffVenue(st);
  const mine = await (await api(`/rest/v1/venue_feedback?select=ease,recommend,comments&venue_id=eq.${vid}&comments=eq.${encodeURIComponent(note)}`, st)).json(); expect(mine).toEqual([{ ease: 4, recommend: 'yes', comments: note }]);
  const ad = await (await api(`/rest/v1/venue_feedback?select=id&comments=eq.${encodeURIComponent(note)}`, await tok('admin'))).json(); expect(ad.length).toBe(1);
  const own = await (await api(`/rest/v1/venue_feedback?select=id&comments=eq.${encodeURIComponent(note)}`, await tok('owner'))).json(); expect(own).toEqual([]); // S1: other staff can't read it
  const other = await (await api(`/rest/v1/venue_feedback?select=id&comments=eq.${encodeURIComponent(note)}`, await tok('a'))).json(); expect(other).toEqual([]);
  // no outbox rows or messages: the outbox only takes booking messages, and this feature never writes to it
  await p.getByTestId('fb-again').click(); await expect(p.getByTestId('fb-send')).toBeVisible();
});

test('guards: anglers, anon and direct table writes are refused', async () => {
  const st = await tok('staff'); const vid = await staffVenue(st); const args = { p_venue: vid, p_ease: 3, p_confusing: '', p_missing: '', p_recommend: 'maybe', p_comments: 'PW guard' };
  expect((await api('/rest/v1/rpc/submit_venue_feedback', await tok('a'), args)).status).toBe(403);
  expect([401, 403, 404]).toContain((await api('/rest/v1/rpc/submit_venue_feedback', null, args)).status);
  expect([401, 403]).toContain((await api('/rest/v1/venue_feedback', st, { venue_id: vid, user_id: '00000000-0000-0000-0000-000000000000', ease: 5, recommend: 'yes' })).status);
  expect(await (await api('/rest/v1/venue_feedback?select=id', null)).json().then((j: any) => Array.isArray(j) ? j.length : 0)).toBe(0);
  const bad = await (await api('/rest/v1/rpc/submit_venue_feedback', st, { ...args, p_ease: 9 })).json(); expect(bad).toEqual({ ok: false, reason: 'ease' });
  const bad2 = await (await api('/rest/v1/rpc/submit_venue_feedback', st, { ...args, p_recommend: 'definitely' })).json(); expect(bad2).toEqual({ ok: false, reason: 'recommend' });
});

test('Expo web: staff send pilot feedback', async ({ browser }) => {
  test.setTimeout(90000); const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); const p = await ctx.newPage(); const B = 'http://localhost:8081';
  await p.goto(B + '/login'); await p.getByTestId('login-staff').click(); await p.waitForTimeout(3000); await p.goto(B + '/dashboard');
  const card = p.getByTestId('fb-card'); await card.waitFor({ timeout: 20000 }); await card.scrollIntoViewIfNeeded(); await expect(card).toContainText('How are we doing?');
  await p.getByTestId('fb-send').click(); await expect(p.getByTestId('fb-msg')).toContainText('1 to 5'); await card.screenshot({ path: MSHOT('expo-error') });
  const w = await p.getByTestId('fb-ease-1').boundingBox(); expect(w!.width).toBeGreaterThanOrEqual(44); // S6
  await p.getByTestId('fb-ease-5').click(); await p.getByTestId('fb-missing').fill('Text reminders for anglers'); await p.getByTestId('fb-rec-maybe').click(); await p.getByTestId('fb-comments').fill('PW expo ' + Date.now());
  await card.screenshot({ path: MSHOT('expo-filled') });
  await p.setViewportSize({ width: 320, height: 800 }); await card.screenshot({ path: MSHOT('expo-320') }); await p.setViewportSize({ width: 390, height: 844 });
  await p.getByTestId('fb-send').click(); await expect(p.getByTestId('fb-msg')).toContainText('Thanks. Your feedback is saved.');
  await card.screenshot({ path: MSHOT('expo-thanks') });
});
