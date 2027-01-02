// Day 3, Parent: tests, marks, online class, meeting, feedback isolation, complaint. Safe to re-run.
const { L, logins, wait, shot, choose } = require('./common.cjs'); const g = L.guard('d3-parent');
const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
const SUBJECT = 'School van arrives late';
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient(); const todo = (process.argv[2] || 'view,iso,complain').split(',');
  const kid = async (email, cls) => (await s.from('students').select('id,full_name,class_name,school_id').eq('guardian_email', email)).data.find(x => !cls || x.class_name === cls);
  const slugOf = { A1: 'crescent-model', B1: 'margalla-heights', D1: 'green-valley' };
  const people = Object.keys(u).filter(k => new RegExp('^(' + (process.env.ONLY ? 'D1' : 'A1|B1') + ')_P(\\d|SIB)_EMAIL$').test(k)).map(k => k.slice(0, -6));
  const family = {}; for (const k of people) family[k] = (await s.from('students').select('id,full_name,class_name,school_id').eq('guardian_email', u[k + '_EMAIL'])).data;
  const ahmad = Object.values(family).flat().find(x => x.full_name === 'Ahmad Khan');
  for (const k of people) {
    const slug = slugOf[k.slice(0, 2)]; const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      const { page: p, errs } = await L.uiLogin(ctx, `/${slug}/login`, u[k + '_EMAIL'], u[k + '_PW']);
      const go = async route => { await p.goto(g.app + route, { waitUntil: 'networkidle', timeout: 60000 }); await wait(3000); return (await p.locator('#content').innerText()); };
      const mine = family[k]; const names = mine.map(x => `${x.full_name} ${x.class_name}`).join(', ');
      if (todo.includes('iso')) {
        const bodies = []; for (const c of mine) bodies.push(await L.api(ctx, 'GET', `/api/parent/children?studentId=${c.id}`));
        const notes = bodies.flatMap(r => r.json?.feedback || []); const has = mine.some(c => c.id === ahmad.id);
        const leak = !has && notes.length > 0 && k.startsWith('A1');
        out(!leak && (!has || notes.length > 0), 'd3-feedback-api', `${k} (${names}): ${notes.length} note(s), ${has ? 'own child' : 'not the child'}`);
        if (!has) { const x = await L.api(ctx, 'GET', `/api/parent/children?studentId=${ahmad.id}`); const t = JSON.stringify(x.json || {}); out(!t.includes('helps classmates') && !t.includes('Ahmad Khan'), 'd3-other-child', `${k} asks for Ahmad Khan: ${x.status}, note or name in reply ${t.includes('helps classmates') || t.includes('Ahmad Khan')}`); }
      }
      if (todo.includes('view') && mine.some(c => c.class_name === 'Class One-A')) {
        for (const route of ['/parent/tests', '/parent/exams', '/parent/report-card', '/parent/online', '/parent/ptm', '/parent/feedback', '/parent']) { const t = await go(route); const n = `d3-${k}-${route.split('/')[2] || 'overview'}`; await shot(p, n); require('fs').writeFileSync(require('path').join(L.OUT, n + '.txt'), t); }
        L.log('INFO', 'd3-parent-view', `${k} (${names}): screens captured`);
      }
      if (todo.includes('complain') && /_P1$/.test(k)) {
        if (!((await s.from('issues').select('id').eq('school_id', mine[0].school_id).eq('subject', SUBJECT)).data || []).length) {
          await go('/parent/complaints'); await p.locator('#content button.btn-primary').first().click(); await wait(1200); const d = p.locator('.drawer.open').last();
          await choose(p, d.locator('.ss-wrap:has([name=type])'), 'Complaint'); await d.locator('[name=subject]').fill(SUBJECT);
          await d.locator('textarea[name=body]').fill('The morning van reached our street after 8:15 on two days this week. Please check the route timing.');
          const res = p.waitForResponse(x => x.url().includes('/api/parent/feedback') && x.request().method() === 'POST', { timeout: 30000 }); await d.locator('button[type=submit]').click(); const r = await res; await wait(2000);
          out(r.status() < 300, 'd3-complaint', `${k}: ${r.status()}`);
        }
      }
      if (errs.length) out(false, 'd3-parent-console', `${k}: ${errs.slice(0, 2).join(' | ')}`);
    } catch (e) { out(false, 'd3-parent', `${k}: ${e.message.replace(/\s+/g, ' ').slice(0, 250)}`); }
    await ctx.close();
  }
  await b.close();
})();
