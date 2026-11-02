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
test('directory rules: no street lines or private owner names via the public API; phone provenance hidden', async () => {
  const sb = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY);
  expect((await sb.from('venues').select('id,phone_source').limit(1)).error?.message || '').toMatch(/permission denied/);
  // street lines only where they match the fishery's official-site address, never on club waters
  const st = await sb.from('venues').select('id,booking_mode,data').eq('is_test', false).or('data->>street.neq.,data->>street2.neq.'); expect(st.error).toBeNull();
  expect(st.data!.length).toBeGreaterThan(0); for (const v of st.data!) { expect(v.data.address_kind).toBe('official_fishery_site'); expect(['walk_up', 'prebook']).toContain(v.data.booking_type); }
  // backfilled directory numbers: shown for commercial fisheries only, never for club / members-only waters
  const ph = await sb.from('venues').select('id,public_phone,booking_mode,data').eq('is_test', false).not('public_phone', 'is', null);
  expect(ph.data!.length).toBeGreaterThan(0); for (const v of ph.data!) { expect(['walk_up', 'prebook']).toContain(v.data.booking_type); expect(v.booking_mode).not.toBe('members_only'); }
  const council = await sb.from('venues').select('id,public_phone').eq('id', 53).single(); expect(council.data?.public_phone).toBeTruthy(); // council official-page landline
  const club = await sb.from('venues').select('id').eq('is_test', false).in('data->>booking_type', ['members_only', 'group_only']).not('public_phone', 'is', null); expect(club.data!.length).toBe(0);
  const fr = await sb.rpc('search_venues', { q: 'Paul Bowman' }); expect(fr.error).toBeNull(); expect(fr.data!.length).toBe(0);
  const pub = await sb.from('venues').select('id,public_phone').in('id', [900001, 900003, 900010]).order('id'); expect(pub.data!.map(v => v.public_phone)).toEqual(['01632 960001', null, null]);
});
