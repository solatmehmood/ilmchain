// Re-test of the 2026-12-25 fixes on staging. Reads only; load failures are faked in the browser.
const path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('final-verify');
(async () => {
  const br = await L.launch();
  const login = async (p, c) => { const x = await L.newContext(br, { viewport: { width: 1024, height: 800 } }); await L.uiLogin(x, p, c.email, c.pw); const pg = x.pages()[0]; await pg.waitForTimeout(5000); return pg; };
  const h = { 'x-vercel-protection-bypass': L.env.VERCEL_AUTOMATION_BYPASS_SECRET || '' };
  for (const u of ['/robots.txt', '/design-system']) { const r = await fetch(g.app + u, { headers: h }); console.log(u, r.status, u === '/robots.txt' ? (await r.text()).replace(/\n/g, ' ').slice(0, 60) : ''); }
  const sa = await login('/login', { email: L.env.STAGING_SA_EMAIL, pw: L.env.STAGING_SA_PASSWORD });
  for (const api of ['schools', 'plans', 'billing-rules']) {
    await sa.route(`**/api/super-admin/${api}*`, r => r.fulfill({ status: 503, contentType: 'application/json', body: '{"ok":false,"error":"down"}' }));
    await sa.goto(g.app + '/super-admin', { waitUntil: 'networkidle' }); await sa.waitForTimeout(3000); const t = await sa.locator('#content').innerText();
    console.log('fail', api, 'guard', /Could Not Load/.test(t), 'figures', /PKR|Riverside|Beaconwood/.test(t)); await sa.unroute(`**/api/super-admin/${api}*`);
  }
  await sa.goto(g.app + '/super-admin/schools', { waitUntil: 'networkidle' }); await sa.waitForTimeout(4000); console.log('good load roshan', /Roshan/.test(await sa.locator('#content').innerText()));
  for (const [tag, pages] of [['alhira-owner', ['/executive', '/executive/settings']], ['alhira-admin1', ['/admin/reports', '/admin/settings']], ['alhira-acct1', ['/accountant', '/accountant/settings']], ['alhira-teacher1', ['/teacher/settings']], ['alhira-fam1', ['/parent/settings']]]) {
    const p = await login('/alhira/login', U.get(tag));
    for (const u of pages) {
      await p.goto(g.app + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(3000);
      const bad = await p.$$eval('.stat-value, #sg-prof-phone', els => els.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.value || e.textContent));
      console.log(tag, u, 'clipped', JSON.stringify(bad)); await p.screenshot({ path: path.join(L.OUT, 'shots', `final-${tag}-${u.split('/').pop()}.png`) });
    }
  }
  await br.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
