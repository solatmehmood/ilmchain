// Firefox and WebKit: each school role signs in and opens every page.
const fs = require('fs'), path = require('path'); const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d4-browsers');
(async () => {
  const u = logins();
  for (const name of ['firefox', 'webkit']) {
    let b; try { b = await require(L.PW)[name].launch({ headless: true, executablePath: process.env.HOME + (name === 'firefox' ? '/.cache/ms-playwright/firefox-1522/firefox/firefox' : '/.cache/ms-playwright/webkit-2287/pw_run.sh') }); } catch (e) { L.log('INFO', 'd4-browsers', `${name} cannot start here: ${e.message.split('\n')[0]}`); continue; }
    for (const [key, role] of [['A_OWNER', 'owner'], ['A_ADMIN1', 'admin'], ['A_ACCT1', 'accountant'], ['A1_T1', 'teacher'], ['A1_P1', 'parent']]) {
      const c = await L.newContext(b, { viewport: { width: 1366, height: 768 } });
      try {
        const { page: p, errs } = await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']); const bad = [];
        const dirs = ['', ...fs.readdirSync(path.join(L.WEB, 'src/app/(portal)', role), { withFileTypes: true }).filter(d => d.isDirectory() && !/\[/.test(d.name)).map(d => '/' + d.name)];
        for (const d of dirs) { await p.goto(`${g.app}/${role}${d}`, { waitUntil: 'networkidle', timeout: 60000 }); await wait(1500); const t = await p.locator('#content').innerText().catch(() => ''); if (t.length < 40 || /Could Not Load/i.test(t)) bad.push(d || '/'); }
        await shot(p, `d4-${name}-${role}`);
        L.log(!bad.length && !errs.length ? 'PASS' : 'FAIL', 'd4-browsers', `${name} ${role}: ${dirs.length} pages${bad.length ? '; empty: ' + bad.join(', ') : ''}${errs.length ? '; console: ' + [...new Set(errs)].slice(0, 3).join(' | ') : ''}`);
      } catch (e) { L.log('FAIL', 'd4-browsers', `${name} ${role}: ${e.message.split('\n')[0].slice(0, 200)}`); }
      await c.close();
    }
    await b.close();
  }
})();
