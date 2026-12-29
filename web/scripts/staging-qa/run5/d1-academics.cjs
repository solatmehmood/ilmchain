// Day 1: link suggested siblings, save a Mon-Sat timetable per class, add syllabus topics, all in the real School Admin UI.
const { L, mail, save, logins, wait, shot, choose } = require('./common.cjs');
const g = L.guard('d1-academics'); const PLAN = require('./plan.cjs');
const TOPICS = { English: [['Unit 1 · Reading', 'Comprehension passages'], ['Unit 1 · Reading', 'New vocabulary'], ['Unit 2 · Writing', 'Paragraph writing']], Mathematics: [['Unit 1 · Numbers', 'Place value'], ['Unit 1 · Numbers', 'Addition and subtraction'], ['Unit 2 · Geometry', 'Basic shapes']] };
const only = process.argv.slice(2); if (only.length) PLAN.splice(0, PLAN.length, ...PLAN.filter(c => only.includes(c.id)));
(async () => {
  const b = await L.launch();
  for (const c of PLAN) {
    const u = logins(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    const { page, errs } = await L.uiLogin(ctx, `/${c.slug}/login`, u[c.admin + '_EMAIL'], u[c.admin + '_PW']);
    const dlg = () => page.locator('[role=dialog]').last(); const text = async () => (await page.locator('#view, main, body').first().innerText()).replace(/\s+/g, ' ');
    const go = async r => { await page.goto(g.app + r, { waitUntil: 'networkidle' }); await wait(1200); };
    const write = async act => { const res = page.waitForResponse(r => r.url().includes('/api/') && !r.url().includes('ui-state') && r.request().method() !== 'GET', { timeout: 20000 }).catch(() => null); await act(); const r = await res; await wait(1200); return r ? `${r.status()} ${new URL(r.url()).pathname}` : 'no write request'; };
    // siblings
    await go('/admin/siblings');
    const links = page.locator('tbody tr button').filter({ hasText: /^\s*Link\s*$/i });
    for (let k = 0; k < 3 && await links.count(); k++) {
      await links.first().click(); await wait(900); await shot(page, `d1-${c.id}-link-drawer`);
      const guardian = await dlg().locator('input').first().inputValue(); const email = mail('p.' + guardian.toLowerCase().replace(/\s+/g, '.') + '.' + c.id.toLowerCase());
      await dlg().locator('input[type=email]').fill(email);
      const res = page.waitForResponse(r => r.url().includes('/api/admin/families') && r.request().method() === 'POST', { timeout: 25000 }).catch(() => null);
      await dlg().locator('button').filter({ hasText: /Link Siblings/i }).click(); const r = await res; const j = r ? await r.json().catch(() => ({})) : {}; const login = (j.data || j).login;
      if (login?.tempPassword) save(`${c.id}_PSIB`, login.email, login.tempPassword);
      L.log(r && r.status() < 300 ? 'PASS' : 'FAIL', 'd1-sibling', `${c.id} ${guardian} ${r ? r.status() : 'no request'} new login ${Boolean(login?.tempPassword)}`); await wait(1500); await go('/admin/siblings');
    }
    await shot(page, `d1-${c.id}-siblings`); L.log('INFO', 'd1-sibling', `${c.id} ${(await text()).split('Link Siblings')[1]?.slice(0, 230)}`);
    for (const s of c.sections) {
      const label = `${s.grade}-${s.section}`;
      await go('/admin/timetable'); await page.locator('.wk-picker button').filter({ hasText: label }).click(); await wait(600);
      const add = page.locator('button').filter({ hasText: /^\s*Add Timetable/i });
      if (await add.count()) {
        await add.first().click(); await wait(900);
        const w = await write(() => page.locator('button:visible').filter({ hasText: /Save Timetable/i }).click());
        L.log(/^2/.test(w) ? 'PASS' : 'FAIL', 'd1-timetable', `${c.id} ${label} ${w}${/^2/.test(w) ? '' : ' ' + (await text()).slice(0, 200)}`);
        await shot(page, `d1-${c.id}-${s.section}-${s.grade.split(' ')[1]}-timetable`);
      }
      for (const [subject, list] of Object.entries(TOPICS)) {
        await go('/admin/syllabus'); if (c.sections.length > 1) await choose(page, page.locator('.pg-filters .ss-wrap').first(), label);
        const row = page.locator('button.sy-row').filter({ hasText: subject }); if (!(await row.count())) { L.log('FAIL', 'd1-syllabus', `${c.id} ${label} no ${subject} row`); continue; }
        if ((await row.innerText()).includes('topics') && !(await row.innerText()).includes('No topics')) continue;
        if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click();
        for (const [unit, title] of list) {
          await page.locator('.sy-item.open button').filter({ hasText: /Add Topic/i }).click(); await wait(500);
          await page.locator('input[name=unit]').fill(unit); await page.locator('input[name=title]').fill(title);
          const w = await write(() => page.locator('[role=dialog]:has(input[name=title]) button').filter({ hasText: /^\s*Save\s*$/i }).click());
          if (!/^2/.test(w)) L.log('FAIL', 'd1-syllabus', `${c.id} ${label} ${subject} ${title} ${w}`);
        }
        L.log('INFO', 'd1-syllabus', `${c.id} ${label} ${(await row.innerText()).replace(/\s+/g, ' ')}`);
      }
    }
    L.log('INFO', 'd1-academics', `${c.id} console errors ${errs.length} ${errs.join(' | ').slice(0, 300)}`); await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
