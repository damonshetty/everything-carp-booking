import { test } from '@playwright/test'; import * as XLSX from 'xlsx'; import fs from 'fs'; import { userPage, login, rndDate, expect, fileDate, cleanAfter } from './helpers';
cleanAfter(test, 'import');
const uk = (iso: string) => iso.split('-').reverse().join('/');
const plus = (iso: string, n: number) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
function csv(name: string, rows: string[][]) { const p = `/tmp/${name}`; fs.writeFileSync(p, rows.map(r => r.map(c => /[,"]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(',')).join('\n')); return p; }
async function upload(page: any, path: string) { await page.goto('/dashboard/import'); await page.getByTestId('template').waitFor(); await page.getByTestId('import-file').setInputFiles(path); await page.getByTestId('preview-go').click(); await page.getByTestId('preview-table').waitFor(); }
const HDR = ['Peg', 'Arrival', 'Departure', 'Nights', 'Lead angler', 'No. of anglers', 'Deposit paid', 'Booked via', 'Mobile', 'Comments'];

test('template downloads and has the expected columns', async ({ page }) => {
  await login(page, 'staff'); await page.goto('/dashboard/import');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('template').click()]);
  const t = fs.readFileSync(await dl.path(), 'utf8'); expect(t).toContain('Lead angler name'); expect(t).toContain('Source');
});

test('clean import from XLSX (UK dates, guessed headers), then live Booked for anglers, then undo frees it live', async ({ browser }) => {
  const d = fileDate('import'); const B = await userPage(browser, 'b'); await B.goto(`/venue/example-lakes-test/book?arrive=${d}&nights=2`); await expect(B.getByTestId('live')).toContainText('Live', { timeout: 15000 });
  for (const s of ['1', '2', '3']) await expect(B.getByTestId(`state-Swim-${s}-TEST-`)).toHaveText('✓ Available');
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HDR,
    ['Swim 1', uk(d), uk(plus(d, 2)), '', 'Test Import One', '2', '£40', 'Phone', '07700 900001', 'fake'],
    ['2', d.slice(8) + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4), '', '2', 'Test Import Two', '1', '30', 'Swimbooker', '', ''],
    ['swim 3 (test)', uk(d), '', '2', 'Test Import Three', '1', '0', 'GoCatch', '', '']]), 'Bookings');
  const p = '/tmp/clean.xlsx'; XLSX.writeFile(wb, p);
  const S = await userPage(browser, 'staff'); await upload(S, p);
  await expect(S.getByTestId('count-ok')).toHaveText('3');
  await S.getByTestId('import-go').click(); await expect(S.getByTestId('done')).toContainText('Imported 3 bookings');
  const t0 = Date.now(); for (const s of ['1', '2', '3']) await expect(B.getByTestId(`state-Swim-${s}-TEST-`)).toHaveText('✕ Booked', { timeout: 10000 });
  console.log(`angler saw imported bookings as Booked after ${Date.now() - t0} ms, no reload`);
  S.once('dialog', x => x.accept()); await S.getByTestId('undo').click(); await expect(S.getByTestId('done')).toContainText('Import undone: 3');
  for (const s of ['1', '2', '3']) await expect(B.getByTestId(`state-Swim-${s}-TEST-`)).toHaveText('✓ Available', { timeout: 10000 });
  await B.context().close(); await S.context().close();
});

test('clashes, unknown swims and bad dates are rejected; only valid rows import', async ({ browser }) => {
  const d = fileDate('import', 1); const S = await userPage(browser, 'staff');
  await upload(S, csv('seed.csv', [HDR, ['Swim 1', uk(d), uk(plus(d, 3)), '', 'Test Seed', '1', '10', 'phone', '', '']]));
  await S.getByTestId('import-go').click(); await expect(S.getByTestId('done')).toContainText('Imported 1 booking');
  const p = csv('clash.csv', [HDR,
    ['Swim 1', uk(plus(d, 1)), uk(plus(d, 2)), '', 'Test Clash Existing', '1', '', 'phone', '', ''], // row 2: overlaps seed
    ['Swim 2', uk(d), uk(plus(d, 2)), '', 'Test In File A', '1', '', 'phone', '', ''],             // rows 3+4 overlap each other
    ['Swim 2', uk(plus(d, 1)), uk(plus(d, 3)), '', 'Test In File B', '1', '', 'phone', '', ''],
    ['Swim 9', uk(d), uk(plus(d, 1)), '', 'Test Unknown', '1', '', 'phone', '', ''],               // row 5
    ['Swim 3', '31/02/2027', '02/03/2027', '', 'Test Bad Date', '1', '', 'phone', '', ''],          // row 6
    ['Swim 3', uk(plus(d, 2)), uk(d), '', 'Test Backwards', '1', '', 'phone', '', ''],              // row 7
    ['Swim 3', uk(d), '', '1', 'Test Valid', '1', '15', 'other', '', '']]);                          // row 8 ok
  await upload(S, p);
  console.log(await S.locator('[data-testid^=prow-]').evaluateAll(es => es.map(e => e.getAttribute('data-testid') + ':' + e.getAttribute('data-status') + ':' + e.textContent)));
  await expect(S.getByTestId('count-ok')).toHaveText('1'); await expect(S.getByTestId('count-clash_existing')).toHaveText('1');
  await expect(S.getByTestId('count-clash_in_file')).toHaveText('2'); await expect(S.getByTestId('count-unknown_swim')).toHaveText('1'); await expect(S.getByTestId('count-bad_date')).toHaveText('2');
  await expect(S.getByTestId('prow-2')).toContainText('booked'); await expect(S.getByTestId('prow-3')).toContainText('overlaps row 4');
  await S.getByTestId('import-go').click(); await expect(S.getByTestId('done')).toContainText('Imported 1 booking'); await expect(S.getByTestId('done')).toContainText('6 rows not imported');
 
  // the angler side: RLS hides imported names, phones and notes; availability only
  const env = Object.fromEntries(fs.readFileSync('../.env.test', 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.split('=')[0], l.slice(l.indexOf('=') + 1)]));
  const tok = await (await fetch('http://localhost:3100/api/test-login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"who":"a"}' })).json();
  const { createClient } = await import('@supabase/supabase-js'); const c = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false }, realtime: { transport: (await import('ws')).default as any } });
  await c.auth.setSession({ access_token: tok.access_token, refresh_token: tok.refresh_token });
  expect((await c.from('bookings').select('id').eq('customer_name', 'Test Valid')).data).toHaveLength(0);
  expect((await c.from('booking_venue_private').select('*')).data).toHaveLength(0);
  expect((await c.from('import_batches').select('*')).data).toHaveLength(0);
  expect((await c.rpc('import_preview', { p_venue: 900001, p_rows: [] })).error?.message).toContain('not venue staff');
  expect((await c.rpc('import_commit', { p_venue: 900001, p_rows: [], p_file: 'x' })).error?.message).toContain('not venue staff');
  // re-importing the same file now finds the valid row clashes too: nothing double-books
  await upload(S, p); await expect(S.getByTestId('count-ok')).toHaveCount(0); await expect(S.getByTestId('import-go')).toBeDisabled();
  // tidy up: undo this test's two batches so repeat runs stay clean
  await S.goto('/dashboard/import'); await S.getByTestId('hist-row').first().waitFor(); for (let i = 0; i < 2; i++) { S.once('dialog', x => x.accept()); const n = await S.getByText('Undo', { exact: true }).count(); await S.getByText('Undo', { exact: true }).first().click(); await expect(S.getByText('Undo', { exact: true })).toHaveCount(n - 1); }
  await S.context().close();
});

test('non-staff cannot use the import functions', async ({ page }) => {
  await login(page, 'a'); await page.goto('/dashboard/import'); await expect(page.getByText("isn't venue staff")).toBeVisible();
});
