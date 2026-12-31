// The other print buttons after the shared print change: payslip, parent report card and parent voucher or receipt.
const fs = require('fs'), path = require('path'); const { L, logins, wait } = require('./common.cjs'); const g = L.guard('d5-prints');
(async () => {
  const u = logins(); const b = await L.launch();
  for (const [name, key, url, steps] of [['payslip', 'A_ACCT1', '/accountant/payroll', ['#content tr button[title*="rint" i], #content tr button[aria-label*="slip" i], #content tr button[aria-label*="rint" i]']], ['report-card', 'A1_P1', '/parent/report-card', ['#content button:text-is("Final Term")']], ['fee-doc', 'A1_P1', '/parent/fees', ['#content button:has-text("Paid (")', '#content button.pc-fee']]]) {
    const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      await c.addInitScript(() => { window.print = () => {}; const rm = Element.prototype.remove; Element.prototype.remove = function () { if (!this.classList.contains('sg-print-host')) rm.call(this); }; });
      const { page: p, errs } = await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']); await p.goto(g.app + url, { waitUntil: 'networkidle' }); await wait(4000);
      for (const sel of steps) { await p.locator(sel).first().click(); await wait(2000); }
      await p.locator('button:visible', { hasText: /Print|Download/ }).last().click(); await wait(500);
      const file = path.join(L.OUT, `d5-print-${name}.pdf`); await p.pdf({ path: file, format: 'A4', landscape: true, printBackground: true });
      const pages = (fs.readFileSync(file, 'latin1').match(/\/Type\s*\/Page\b/g) || []).length; const text = (await p.locator('.sg-print-host').innerText()).replace(/\s+/g, ' ');
      L.log(pages >= 1 && text.length > 100 && !errs.length ? 'PASS' : 'FAIL', 'd5-prints', `${name}: ${pages} page(s), ${text.length} chars`);
    } catch (e) { L.log('FAIL', 'd5-prints', `${name}: ${e.message.replace(/\s+/g, ' ').slice(0, 250)}`); }
    await c.close();
  }
  await b.close();
})();
