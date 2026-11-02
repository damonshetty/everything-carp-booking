// Follow-up to 2afc57a (TEST only): raw contact columns locked from anon/anglers; Setup toggle 'Show this as our public booking number' (default off).
import { test } from '@playwright/test'; import path from 'node:path'; import { createClient } from '@supabase/supabase-js'; import { userPage, expect, env } from './helpers';
const SHOT = (n: string) => path.join(__dirname, '..', 'shots', 'contacts-' + n + '.png');
test('anon API cannot read phone_display or private contacts; public_phone is rule-filtered', async () => {
  const sb = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY);
  const raw = await sb.from('venues').select('id,phone_display').eq('id', 900001); expect(raw.error?.message || '').toMatch(/permission denied/);
  const star = await sb.from('venues').select('*').eq('id', 900001); expect(star.error).toBeTruthy();
  const pub = await sb.from('venues').select('id,public_phone,data').in('id', [900001, 900003, 900010]).order('id'); expect(pub.error).toBeNull();
  expect(pub.data!.map(v => v.public_phone)).toEqual(['01632 960001', null, null]); for (const v of pub.data!) expect(JSON.stringify(v.data)).not.toMatch(/bailiff|gate_postcode|secretary/);
  const priv = await sb.from('venue_private_contacts').select('*'); expect(priv.data?.length || 0).toBe(0);
});
test('Setup toggle: owner/staff switch the public booking number off and on; anglers follow; admin sees club rule', async ({ browser }) => {
  const anon = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY); const pp = async (id: number) => (await anon.from('venues').select('public_phone').eq('id', id).single()).data?.public_phone ?? null;
  expect(await pp(900010)).toBeNull(); // default off (unflagged venue)
  const o = await userPage(browser, 'staff'); await o.setViewportSize({ width: 390, height: 844 }); await o.goto('/dashboard');
  const t = o.getByTestId('public-number-toggle'), st = o.getByTestId('public-number-status');
  await expect(t).toBeChecked(); await t.click(); await expect(t).not.toBeChecked(); await expect(st).toContainText('Not shown to anglers'); expect(await pp(900001)).toBeNull();
  await o.getByTestId('public-number-card').screenshot({ path: SHOT('toggle-off') });
  await t.click(); await expect(t).toBeChecked(); await expect(st).toContainText('Anglers see 01632 960001'); expect(await pp(900001)).toBe('01632 960001');
  await o.getByTestId('public-number-card').screenshot({ path: SHOT('toggle-on') }); await o.context().close();
  const ad = await userPage(browser, 'admin'); await ad.goto('/admin/setup'); await ad.getByTestId('admin-venue').selectOption('900003');
  await expect(ad.getByTestId('public-number-status')).toContainText('Club water'); await ad.getByTestId('public-number-card').screenshot({ path: SHOT('admin-toggle-club') });
  await ad.getByTestId('admin-venue').selectOption('900010'); await expect(ad.getByTestId('public-number-toggle')).not.toBeChecked(); await ad.context().close();
});
