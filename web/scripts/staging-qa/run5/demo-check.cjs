// Staging check: no demo calendar event in any role's ticker or the school calendar, and the three removed parent routes still redirect.
const fs = require('fs'), path = require('path'); const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('demo-check');
const src = fs.readFileSync(path.join(L.WEB, 'src/lib/config/navigation.ts'), 'utf8'); const demo = [...src.split('SCHOOL_TICKER_EVENTS')[1].split('];')[0].matchAll(/title: "([^"]+)"/g)].map(m => m[1]);
(async () => {
  const u = logins(); const b = await L.launch();
  for (const [key, urls] of [['A_ADMIN1', ['/admin', '/admin/setup']], ['A_OWNER', ['/owner']], ['A_ACCT1', ['/accountant']], ['A1_T1', ['/teacher']], ['A1_P1', ['/parent', '/parent/exams', '/parent/feedback', '/parent/attendance']]]) {
    const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      const { page: p, errs } = await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']);
      for (const url of urls) {
        const n = errs.length; await p.goto(g.app + url, { waitUntil: 'networkidle' }); await wait(3500);
        const text = await p.locator('body').evaluate(el => el.textContent); const hit = demo.filter(t => text.includes(t)); const at = new URL(p.url()).pathname;
        L.log(!hit.length && errs.length === n && !/404|Application error/.test(await p.locator('h1').first().innerText().catch(() => '')) ? 'PASS' : 'FAIL', 'demo-check', `${key} ${url} -> ${at}; demo ${hit.length}/${demo.length}; errors ${errs.slice(n).join(' | ').slice(0, 150) || 0}`);
      }
    } catch (e) { L.log('FAIL', 'demo-check', `${key}: ${e.message.split('\n')[0]}`); }
    await c.close();
  }
  await b.close();
})();
