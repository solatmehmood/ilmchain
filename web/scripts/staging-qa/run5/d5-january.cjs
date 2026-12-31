// Browser clock at 5 Jan 2027: Super Admin pages, and each school role's main create drawer (read only, nothing saved).
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d5-january');
(async () => {
  const u = logins(); const b = await L.launch();
  for (const [key, pages] of [['SA', ['/super-admin', '/super-admin/revenue', '/super-admin/payments', '/super-admin/schools']], ['A_ADMIN1', ['/admin/expenses', '/admin/students', '/admin/exams']], ['A_ACCT1', ['/accountant/payroll', '/accountant/challans']], ['A1_T1', ['/teacher/diary', '/teacher/online', '/teacher/exams']], ['A_OWNER', ['/owner/finance', '/owner/complaints']]]) {
    const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      const { page: p, errs } = key === 'SA' ? await L.uiLogin(c, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD) : await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']);
      await p.clock.setFixedTime(new Date('2027-01-05T10:00:00+05:00'));
      for (const url of pages) {
        await p.goto(g.app + url, { waitUntil: 'networkidle', timeout: 60000 }); await wait(3500); const name = 'jan5' + url.replace(/\//g, '-'); await shot(p, name);
        const months = [...new Set((await p.locator('#content').innerText()).match(/(Dec|December|Jan|January) 202[67]/g) || [])];
        const btn = p.locator('#content button.btn-primary:visible').first(); let inDrawer = [];
        if (await btn.count()) { await btn.click().catch(() => {}); await wait(1200); const d = p.locator('.drawer.open'); if (await d.count()) { inDrawer = await d.last().evaluate(el => [el.querySelector('h2,h3')?.textContent, ...[...el.querySelectorAll('input,button')].map(x => x.value || x.textContent).filter(t => /202[67]/.test(t))]); await shot(p, name + '-drawer'); } }
        L.log('INFO', 'd5-january', `${url}: page ${months.join(', ') || '-'}; drawer ${JSON.stringify(inDrawer)}`);
      }
      if (errs.length) L.log('FAIL', 'd5-january-console', `${key}: ${errs.slice(0, 2).join(' | ')}`);
    } catch (e) { L.log('FAIL', 'd5-january', `${key}: ${e.message.split('\n')[0]}`); }
    await c.close();
  }
  await b.close();
})();
