// Read-only: every page of every role at phone, tablet and laptop widths; sideways scroll, clipped tables and console errors.
const fs = require('fs'), path = require('path'); const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d4-sweep');
const WIDTHS = (process.env.WIDTHS || '390,768,1366').split(',').map(Number);
const pages = role => ['', ...fs.readdirSync(path.join(L.WEB, 'src/app/(portal)', role), { withFileTypes: true }).filter(d => d.isDirectory() && !/\[/.test(d.name)).map(d => '/' + d.name)].map(x => '/' + role + x);
(async () => {
  const u = logins(); const b = await L.launch();
  await Promise.all([['A_OWNER', 'owner'], ['A_ADMIN1', 'admin'], ['A_ACCT1', 'accountant'], ['A1_T1', 'teacher'], ['A1_P1', 'parent'], ['SA', 'super-admin']].filter(x => !process.argv[2] || process.argv[2].includes(x[1])).map(async ([key, role]) => {
    const c = await L.newContext(b, { viewport: { width: 1366, height: 768 } });
    try {
      const { page: p, errs } = key === 'SA' ? await L.uiLogin(c, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD) : await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']);
      for (const url of pages(role)) {
        await p.setViewportSize({ width: 1366, height: 768 }); await p.goto(g.app + url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await wait(3000);
        for (const w of WIDTHS) {
          await p.setViewportSize({ width: w, height: 844 }); await wait(900);
          const bad = await p.evaluate(phone => { const out = []; const over = document.documentElement.scrollWidth - window.innerWidth; if (over > 2) out.push('page +' + over);
            if (!phone) for (const t of document.querySelectorAll('#content table')) { if (!t.offsetParent) continue; const more = t.scrollWidth - t.parentElement.clientWidth; if (more > 2) out.push('table +' + more); } return out; }, w < 641);
          if (bad.length) { L.log('FAIL', 'd4-width', `${url} at ${w}: ${bad.join(', ')}`); await shot(p, `d4-${url.replace(/\//g, '-').slice(1)}-${w}`); }
        }
      }
      L.log(errs.length ? 'FAIL' : 'PASS', 'd4-sweep', `${role}: ${pages(role).length} pages x ${WIDTHS.join('/')}${errs.length ? '; console: ' + [...new Set(errs)].slice(0, 3).join(' | ') : ', no console errors'}`);
    } catch (e) { L.log('FAIL', 'd4-sweep', `${key}: ${e.message.split('\n')[0]}`); }
    await c.close();
  }));
  await b.close();
})();
