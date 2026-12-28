// Parent Fees page: rows open the challan and receipt; child pill switches the figures.
const K = require('./lib.cjs'); const S = K.suite('parent-fees');
(async () => {
  const { p, log } = await K.session('qa-cg-parent1@ilmchain.test', { width: 1440, height: 900 });
  const open = async () => { await K.go(p, '/parent/fees'); await p.locator('.pc-fees .stats').waitFor({ timeout: 40000 }); await p.locator('.pc-fee').first().waitFor({ timeout: 40000 }); };
  const dialog = () => p.locator('[role=dialog]:visible').last();
  await S.t('PA-FEE-01', 'Smoke', 'Open Fees and click a month', 'Challan opens', async () => { await open(); await p.locator('.pc-fee').first().click(); await dialog().waitFor(); K.ok(/challan|voucher/i.test(await dialog().innerText()), 'no challan'); });
  await S.t('PA-FEE-02', 'Regression', 'Paid tab, click a payment', 'Receipt opens', async () => { await open(); await p.getByRole('button', { name: /^Paid \(/ }).click(); await p.locator('.pc-fee[title="View receipt"]').first().click(); await dialog().waitFor(); K.ok(/receipt/i.test(await dialog().innerText()), 'no receipt'); });
  await S.t('PA-FEE-03', 'Regression', 'Pick the other child pill', 'Name and amounts change to that child', async () => { await open(); const a = await p.locator('.pc-fees').innerText(); await p.locator('.pc-kid-pills button').nth(1).click(); await K.w(800); const b = await p.locator('.pc-fees .stats').innerText(); K.ok(!a.includes(b), 'same figures'); K.ok((await p.locator('.pc-kid-pills button.on').innerText()).includes('Huzaifa'), 'name'); });
  await S.t('PA-FEE-05', 'Regression', 'Pick a month in the calendar, then Reset', 'Only that month is listed; Reset brings all back', async () => { await open(); const all = await p.locator('.pc-fee').count(); await p.getByRole('button', { name: 'Month', exact: true }).click(); await p.getByRole('button', { name: /^Nov$/ }).first().click(); await K.w(600); K.eq(await p.locator('.pc-fee').count(), 1, 'month'); await p.getByRole('button', { name: 'Reset' }).click(); await K.w(400); K.eq(await p.locator('.pc-fee').count(), all, 'reset'); });
  await S.t('PA-FEE-06', 'Regression', 'Compare the To Pay and Paid tabs', 'To Pay has no paid month; Paid has only payments', async () => { await open(); K.ok((await p.locator('.pc-fee').allInnerTexts()).every((t) => !/\bPaid\b/.test(t)), 'paid row in To Pay'); await p.getByRole('button', { name: /^Paid \(/ }).click(); await K.w(400); K.ok((await p.locator('.pc-fee').allInnerTexts()).every((t) => !/Overdue|\bDue\b|Partial/.test(t)), 'unpaid row in Paid'); });
  await S.t('PA-FEE-04', 'Smoke', 'Open the page', 'No console errors', async () => { log.console.length = 0; await open(); K.ok(!log.console.length, log.console[0]); });
  await S.done(); process.exit(0);
})();
