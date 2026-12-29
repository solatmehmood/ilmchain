// Re-open each class timetable and save it, waiting for the success toast.
const { L, logins, wait, shot, choose } = require('./common.cjs');
const g = L.guard('d1-tt'); const PLAN = require('./plan.cjs');
(async () => {
  const b = await L.launch();
  for (const c of PLAN) {
    const u = logins(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    const { page, errs } = await L.uiLogin(ctx, `/${c.slug}/login`, u[c.admin + '_EMAIL'], u[c.admin + '_PW']);
    for (const s of c.sections) {
      const label = `${s.grade}-${s.section}`;
      await page.goto(g.app + '/admin/timetable', { waitUntil: 'networkidle' }); await wait(1500);
      await page.locator('.wk-picker button').filter({ hasText: label }).click(); await wait(800);
      await page.locator('button:visible').filter({ hasText: /^\s*(Add|Edit) Timetable/i }).first().click(); await wait(900);
      const picks = page.locator('button:visible').filter({ hasText: /Save Timetable/i }).locator('xpath=ancestor::*[@role="dialog"][1]').locator('.ss-wrap');
      for (const [i, subject] of ['English', 'Mathematics', 'Urdu'].entries()) {
        const box = picks.nth(i); if (!(await box.count()) || !/Choose subject/i.test(await box.innerText() + await box.locator('input:not([type=hidden])').inputValue().catch(() => ''))) continue;
        await box.click(); await wait(400); await page.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: new RegExp('^' + subject) }).first().click(); await wait(300);
      }
      const form = await page.locator('button:visible').filter({ hasText: /Save Timetable/i }).locator('xpath=ancestor::aside[1]').innerText().catch(() => '');
      const t0 = Date.now(); await page.locator('button:visible').filter({ hasText: /Save Timetable/i }).click();
      const ok = await page.getByText('Timetable saved').first().waitFor({ timeout: 40000 }).then(() => true).catch(() => false);
      L.log(ok ? 'PASS' : 'FAIL', 'd1-timetable-resave', `${c.id} ${label} ${((Date.now() - t0) / 1000).toFixed(1)}s${ok ? '' : ' | ' + form.replace(/\s+/g, ' ').slice(0, 300)}`);
      if (!ok) await shot(page, `d1-${c.id}-${label.replace(/\W+/g, '-')}-tt-fail`);
      await wait(1500);
    }
    L.log('INFO', 'd1-timetable-resave', `${c.id} console errors ${errs.length} ${errs.join(' | ').slice(0, 200)}`); await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
