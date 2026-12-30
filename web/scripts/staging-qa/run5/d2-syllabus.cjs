// Day 2: each teacher marks the first uncovered topic of their first subject with topics. Skips a teacher already done.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d2-syllabus');
const SLUG = { A: 'crescent-model', B: 'margalla-heights', C: 'riverside-academy' };
(async () => {
  const u = logins(); const b = await L.launch();
  for (const k of Object.keys(u).filter(k => /^[ABC]\d_T\d_EMAIL$/.test(k)).map(k => k.slice(0, -6)).filter(k => !process.argv[2] || process.argv[2].split(",").includes(k))) {
    const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      const { page: p } = await L.uiLogin(ctx, `/${SLUG[k[0]]}/login`, u[k + '_EMAIL'], u[k + '_PW']);
      await p.goto(g.app + '/teacher/syllabus', { waitUntil: 'networkidle', timeout: 60000 }); await wait(3500);
      const rows = p.locator('.sy-row:visible'); const n = await rows.count(); let msg = `no topics in ${n} subjects`, ok = true;
      for (let i = 0; i < n; i++) {
        if (!/of [1-9]/.test(await rows.nth(i).innerText())) continue;
        await rows.nth(i).click(); await wait(600);
        if (await p.locator('.sy-check[aria-checked=true]').count()) { msg = 'already ticked'; break; }
        const box = p.locator('.sy-check[aria-checked=false]').first(); if (!(await box.count())) continue;
        if (!(await box.isVisible())) { await p.locator('.sy-chead').first().click(); await wait(500); }
        if (!(await box.count()) || !(await box.isVisible())) { msg = 'no tick box for this teacher'; continue; }
        await box.click(); await wait(900);
        const res = p.waitForResponse(x => x.url().includes('/api/') && x.request().method() !== 'GET' && !x.url().includes('ui-state'), { timeout: 40000 });
        await p.locator('[role=dialog]:visible').last().locator('button.btn-primary').click(); const r = await res; await wait(2000);
        const after = (await rows.nth(i).innerText()).replace(/\s+/g, ' ');
        ok = r.status() < 300 && !/ 0 of /.test(' ' + after); msg = `${r.status()} ${after}`; break;
      }
      L.log(ok ? 'PASS' : 'FAIL', 'd2-syllabus', `${k}: ${msg}`); await shot(p, `d2-${k}-syllabus`);
    } catch (e) { L.log('FAIL', 'd2-syllabus', `${k}: ${e.message.replace(/\s+/g, ' ').slice(0, 250)}`); }
    await ctx.close();
  }
  await b.close();
})();
