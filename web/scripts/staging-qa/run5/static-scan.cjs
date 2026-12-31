// Read-only: every page per role on staging; reports demo-seed text that a real school should never see.
const fs = require('fs'), path = require('path'); const { L, logins, wait } = require('./common.cjs'); const g = L.guard('static-scan');
const R = 'src/app/(portal)'; const pages = role => ['', ...fs.readdirSync(path.join(L.WEB, R, role), { withFileTypes: true }).filter(d => d.isDirectory() && !/\[/.test(d.name)).map(d => '/' + d.name)].map(x => '/' + role + x);
const RE = /Beaconwood|beacons|Imran Malik|Sarah Ahmed|Ayaan|Zoya Malik|Usman Tariq|DHA Campus|Gulberg Campus|Clifton|K-Electric|2025[–-]26|2027[–-]28/gi;
(async () => {
  const u = logins(); const b = await L.launch();
  await Promise.all([['A_OWNER', 'owner'], ['A_ADMIN1', 'admin'], ['A_ACCT1', 'accountant'], ['A1_T1', 'teacher'], ['A1_P1', 'parent']].map(async ([key, role]) => {
    const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      const { page: p } = await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']);
      for (const url of pages(role)) {
        await p.goto(g.app + url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await wait(3000);
        const text = await p.locator('body').evaluate(el => el.textContent); const hit = [...new Set(text.match(RE) || [])];
        if (hit.length || /\/How|guides/.test(url)) console.log(url, hit.join(', ') || 'clean');
      }
      console.log(role, 'done', pages(role).length, 'pages');
    } catch (e) { console.log(key, 'FAIL', e.message.split('\n')[0]); }
    await c.close();
  }));
  await b.close();
})();
