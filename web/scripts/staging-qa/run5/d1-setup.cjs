// Day 1: each School Admin sets working days, a calendar event and classes with fees. Usage: node d1-setup.cjs
const { L, logins, wait, shot, choose } = require('./common.cjs');
const g = L.guard('d1-setup'); const PLAN = require('./plan.cjs');
(async () => {
  const b = await L.launch();
  for (const c of PLAN) {
    const u = logins(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    const { page, errs } = await L.uiLogin(ctx, `/${c.slug}/login`, u[c.admin + '_EMAIL'], u[c.admin + '_PW']);
    const dlg = () => page.locator('[role=dialog]').last();
    const open = async (re) => { await page.goto(g.app + '/admin/setup', { waitUntil: 'networkidle' }); await wait(600); await page.locator('#view button, main button').filter({ hasText: re }).first().click({ timeout: 15000 }).catch(async e => { await shot(page, 'd1-fail'); console.log('URL', page.url()); throw e; }); await wait(700); };
    const submit = async (name) => { const res = page.waitForResponse(r => r.url().includes('/api/') && !r.url().includes('ui-state') && r.request().method() !== 'GET', { timeout: 20000 }).catch(() => null); await dlg().getByRole('button', { name: new RegExp("^\\s*" + name + "$", "i") }).click(); const r = await res; await wait(1200); return r ? `${r.status()} ${new URL(r.url()).pathname}` : 'no write request seen'; };
    await open(/Edit Session/i); await choose(page, dlg().locator('.ss-wrap:has([name=days])'), 'Monday – Saturday');
    L.log('INFO', 'd1-session', `${c.id} ${await submit('Save Changes')}`);
    await open(/Add Event/i); await dlg().locator('input[name=title]').fill('Parent Teacher Meeting');
    L.log('INFO', 'd1-event', `${c.id} ${await submit('Add To Calendar')}`);
    await page.reload({ waitUntil: 'networkidle' }); await wait(1000);
    let t = await page.locator('#view, main').first().innerText();
    L.log(/Monday – Saturday/.test(t) && /Parent Teacher Meeting/.test(t) ? 'PASS' : 'FAIL', 'd1-session', `${c.id} working days and event after reload`);
    for (const s of c.sections) {
      await open(/^\s*Classes/i); await page.locator('#view button, main button').filter({ hasText: /Add Section/i }).first().click(); await wait(700);
      await choose(page, dlg().locator('.ss-wrap:has([name=grade])'), s.grade); await choose(page, dlg().locator('.ss-wrap:has([name=section])'), s.section);
      await dlg().locator('input[name=room]').fill(s.room); await dlg().locator('input[name=cap]').fill(String(s.cap));
      for (const [n, v] of [['tuition', s.fee[0]], ['activity', s.fee[1]], ['lab', s.fee[2]]]) await dlg().locator(`input[name=${n}]`).fill(String(v));
      L.log('INFO', 'd1-class', `${c.id} ${s.grade}-${s.section} ${await submit('Add Section')}`);
    }
    await open(/^\s*Classes/i); await wait(600); await shot(page, `d1-${c.id}-classes`);
    L.log('INFO', 'd1-class', `${c.id} after reload: ${(await page.locator('#view, main').first().innerText()).replace(/\s+/g, ' ').split('Classes And Sections')[1]?.slice(0, 400)}`);
    L.log('INFO', 'd1-setup', `${c.id} console errors ${errs.length} ${errs.join(' | ').slice(0, 300)}`); await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
