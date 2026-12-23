// Read-only: pages with the BROWSER clock moved (server date is not moved, so this covers client date logic only).
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('dates');
(async () => {
  const br = await L.launch(), out = [];
  for (const [tag, pages] of [['alhira-admin1', ['/admin', '/admin/attendance', '/admin/expenses', '/admin/reports']], ['alhira-acct1', ['/accountant', '/accountant/challans', '/accountant/collections']], ['alhira-fam1', ['/parent', '/parent/fees']], ['alhira-owner', ['/executive', '/executive/finance']]]) {
    const c = await L.newContext(br, { viewport: { width: 1280, height: 800 } }); await c.route('**/api/**', r => r.request().method() === 'GET' ? r.continue() : r.abort());
    const u = U.get(tag); await L.uiLogin(c, '/alhira/login', u.email, u.pw); const p = c.pages()[0] || await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 120)));
    for (const [label, at] of [['jan', '2027-01-01T00:30:00+05:00'], ['apr', '2027-04-01T09:00:00+05:00']]) {
      await p.clock.setFixedTime(new Date(at));
      for (const u2 of pages) { const n = errs.length; await p.goto(g.app + u2, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(3000); const t = await p.locator('body').innerText(); const bad = (t.match(/NaN|undefined|Invalid Date|-\d+ days?|Week -?\d+ of \d+/g) || []).slice(0, 3); await p.screenshot({ path: path.join(L.OUT, 'shots', `date-${label}-${tag}${u2.replace(/\//g, '_')}.png`) }); const row = { label, tag, page: u2, bad, errors: errs.slice(n), login: /Sign In To/.test(t) }; out.push(row); console.log(label, tag, u2, bad.join(), row.errors.length ? row.errors[0] : '', row.login ? 'LOGIN' : ''); }
    }
    await c.close();
  }
  fs.writeFileSync(path.join(L.OUT, 'logs', 'dates.json'), JSON.stringify(out, null, 1)); await br.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
