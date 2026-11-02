import { test } from '@playwright/test'; import fs from 'fs'; import { login, rndDate, fileDate, cleanAfter } from './helpers';
cleanAfter(test, 'import-shots');
const uk = (iso: string) => iso.split('-').reverse().join('/'); const plus = (iso: string, n: number) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
for (const [tag, vp] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 900 }]] as const)
  test(`import screenshots ${tag}`, async ({ page }) => {
    await page.setViewportSize(vp); const d = fileDate('import-shots'); const s = async (n: string) => { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(150); return page.screenshot({ path: `shots/import-${n}-${tag}.png`, fullPage: true }); };
    fs.writeFileSync('/tmp/shots.csv', ['Swim,Start date,End date,Lead angler name,Party size,Paid,Source,Notes', `Swim 1,${uk(d)},${uk(plus(d, 2))},Test Angler One,2,£40,Phone,fake`,
      `Swim 2,${uk(d)},${uk(plus(d, 1))},Test Angler Two,1,30,Swimbooker,`, `Swim 2,${uk(d)},${uk(plus(d, 2))},Test Angler Three,1,30,GoCatch,`, `Swim 7,${uk(d)},${uk(plus(d, 1))},Test Angler Four,1,0,Phone,`, `Swim 3,31/02/2027,02/03/2027,Test Angler Five,1,0,Phone,`].join('\n'));
    await login(page, 'staff'); await page.goto('/dashboard/import'); await page.getByTestId('template').waitFor(); await s('1-upload');
    await page.getByTestId('import-file').setInputFiles('/tmp/shots.csv'); await page.getByTestId('preview-go').waitFor(); await s('2-columns');
    await page.getByTestId('preview-go').click(); await page.getByTestId('preview-table').waitFor(); await s('3-preview');
    await page.getByTestId('import-go').click(); await page.getByTestId('done').waitFor(); await s('4-done');
    page.once('dialog', x => x.accept()); await page.getByTestId('undo').click(); await page.getByText('Import undone').waitFor();
  });
