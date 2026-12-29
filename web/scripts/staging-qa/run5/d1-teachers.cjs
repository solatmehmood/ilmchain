// Day 1: School Admin adds teachers, sets class teachers and subject teachers in the real UI.
const { L, mail, save, logins, wait, shot, choose } = require('./common.cjs');
const g = L.guard('d1-teachers'); const PLAN = require('./plan.cjs');
(async () => {
  const b = await L.launch(); let seq = 0;
  for (const c of PLAN) {
    const u = logins(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    const { page, errs } = await L.uiLogin(ctx, `/${c.slug}/login`, u[c.admin + '_EMAIL'], u[c.admin + '_PW']);
    const dlg = () => page.locator('[role=dialog]').last(); const main = () => page.locator('#view, main').first();
    const go = async r => { await page.goto(g.app + r, { waitUntil: 'networkidle' }); await wait(900); };
    const write = async (act) => { const res = page.waitForResponse(r => r.url().includes('/api/') && !r.url().includes('ui-state') && r.request().method() !== 'GET', { timeout: 20000 }).catch(() => null); await act(); const r = await res; await wait(1200); return { r, j: r ? await r.json().catch(() => ({})) : {}, s: r ? `${r.status()} ${new URL(r.url()).pathname}` : 'no write request' }; };
    for (const [i, [name, alias]] of c.teachers.entries()) {
      const key = `${c.id}_T${i + 1}`; if (logins()[key + '_EMAIL']) continue;
      await go('/admin/staff'); await page.locator('button').filter({ hasText: /^\s*Add staff/i }).first().click(); await wait(800);
      await dlg().locator('input[name=name]').fill(name); await dlg().locator('input[name=email]').fill(mail('t.' + alias));
      const w = await write(() => dlg().locator('input[name=email]').press('Enter'));
      const o = (w.j.data || w.j).onboarding || w.j.data || w.j; const pw = o.tempPassword;
      if (pw) save(key, mail('t.' + alias), pw);
      L.log(pw ? 'PASS' : 'FAIL', 'd1-teacher', `${c.id} ${name} ${w.s}${pw ? '' : ' ' + JSON.stringify(w.j).slice(0, 200)}`);
    }
    for (const [i, s] of c.sections.entries()) {
      const label = `${s.grade}-${s.section}`, t = c.teachers[i % c.teachers.length][0];
      await go('/admin/setup'); await page.locator('button').filter({ hasText: /^\s*Classes/i }).first().click(); await wait(600);
      const tr = page.locator('tr.clickable').filter({ hasText: label }).first(); if ((await tr.innerText()).includes(t)) continue; await tr.click(); await wait(800);
      await choose(page, dlg().locator('.ss-wrap:has([name=teacher])'), t);
      const w = await write(() => dlg().locator('.d-foot button, footer button').filter({ hasText: /Save/i }).first().click());
      L.log(/^2/.test(w.s) ? 'PASS' : 'FAIL', 'd1-classteacher', `${c.id} ${label} -> ${t}: ${w.s}`);
    }
    for (const [i, s] of c.sections.entries()) {
      const label = `${s.grade}-${s.section}`;
      for (const [n, subject] of ['English', 'Mathematics', 'Urdu'].entries()) {
        const t = c.teachers[(i + n) % c.teachers.length][0];
        await go('/admin/setup'); await page.locator('button').filter({ hasText: /^\s*Subjects/i }).first().click(); await wait(500);
        await page.locator('button').filter({ hasText: /Subject Teachers/i }).first().click(); await wait(600);
        await choose(page, page.locator('.ss-wrap:visible').first(), label);
        const row = page.locator('tbody tr').filter({ hasText: subject });
        if (await row.count()) await row.first().getByRole('button', { name: `Edit ${subject}` }).click();
        else { await page.locator('button.btn-primary').filter({ hasText: /Assign subject/i }).first().click(); await wait(600); await choose(page, dlg().locator('.ss-wrap').first(), subject); }
        await wait(600); await choose(page, dlg().locator('.ss-wrap').last(), t);
        const w = await write(() => dlg().locator('button').filter({ hasText: /^\s*Save\s*$/i }).click());
        L.log(/^2/.test(w.s) ? 'PASS' : 'FAIL', 'd1-subject', `${c.id} ${label} ${subject} -> ${t}: ${w.s}`);
      }
    }
    await go('/admin/setup'); await page.locator('button').filter({ hasText: /^\s*Classes/i }).first().click(); await wait(1000); await shot(page, `d1-${c.id}-teachers`);
    L.log('INFO', 'd1-teachers', `${c.id} ${(await main().innerText()).replace(/\s+/g, ' ').split('Classes And Sections')[1]?.slice(0, 300)}`);
    L.log('INFO', 'd1-teachers', `${c.id} console errors ${errs.length} ${errs.join(' | ').slice(0, 300)}`); await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
