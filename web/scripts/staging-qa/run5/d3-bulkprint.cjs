// Bulk voucher print: every voucher of one class goes to the printer (PDF of the print view, saved for review).
const fs = require('fs'), path = require('path'); const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d3-bulkprint');
(async () => {
  const u = logins(); const b = await L.launch(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; const rm = Element.prototype.remove; Element.prototype.remove = function () { if (!this.classList.contains('sg-print-host')) rm.call(this); }; });
  const { page: p, errs } = await L.uiLogin(ctx, '/crescent-model/login', u.A_ACCT1_EMAIL, u.A_ACCT1_PW);
  await p.goto(g.app + '/accountant/challans', { waitUntil: 'networkidle', timeout: 60000 }); await wait(5000);
  await p.getByText('Class One-A', { exact: true }).first().click(); await wait(2500);
  const btn = p.locator('button', { hasText: /Bulk vouchers \(\d+\)/ }).first(); const n = +(await btn.innerText()).match(/\d+/)[0];
  await btn.click(); await wait(2000); const docs = p.locator('#voucher-doc').first(); const names = (await docs.innerText());
  await p.locator('.drawer.open button', { hasText: /Print \d+ voucher/i }).click(); await wait(200);
  const file = path.join(L.OUT, 'd3-bulk-vouchers.pdf');
  await p.pdf({ path: file, format: 'A4', landscape: true, printBackground: true }); await shot(p, 'd3-bulk-vouchers');
  const printed = await p.evaluate(() => window.__printed || 0); const breaks = await p.locator('.sg-print-host .vc-break').count();
  const pages = (fs.readFileSync(file, 'latin1').match(/\/Type\s*\/Page\b/g) || []).length;
  L.log(printed === 1 && breaks === n - 1 && pages === n ? 'PASS' : 'FAIL', 'd3-bulkprint', `${n} vouchers: print called ${printed}, page breaks ${breaks}, PDF pages ${pages}, names ${names.length} chars`);
  if (errs.length) L.log('FAIL', 'd3-bulkprint-console', errs.slice(0, 2).join(' | '));
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
