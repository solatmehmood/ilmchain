// Day 3, School Admin: mid-term papers with class-time and room clash checks, running cost, one-time purchase. Safe to re-run.
const { L, logins, wait, shot, choose } = require('./common.cjs'); const g = L.guard('d3-admin');
const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
const DATE = '2027-01-12';
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient(); const todo = (process.argv[2] || 'exam,expense').split(',');
  for (const [key, slug] of [['A_ADMIN1', 'crescent-model'], ['B_ADMIN1', 'margalla-heights']]) {
    const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); let p;
    try {
      const me = (await s.from('profiles').select('school_id,campus_id').eq('email', u[key + '_EMAIL']).single()).data;
      const r0 = await L.uiLogin(ctx, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); p = r0.page;
      const go = async route => { await p.goto(g.app + route, { waitUntil: 'networkidle', timeout: 60000 }); await wait(3500); };
      const d = () => p.locator('.drawer.open').last(); const sel = (n, l) => choose(p, d().locator(`.ss-wrap:has([name=${n}])`), l);
      const pick = async (box, iso) => { const [y, m, dd] = iso.split('-').map(Number); await box.click(); await wait(400); await p.selectOption('[aria-label="Select year"]', String(y)); await p.selectOption('[aria-label="Select month"]', String(m)); await p.locator('[aria-label="Select month"]').locator('xpath=ancestor::div[.//span[text()="Su"]][1]').getByRole('button', { name: String(dd), exact: true }).click(); await wait(400); };
      const sent = async (path, click) => { const res = p.waitForResponse(x => x.url().includes(path) && x.request().method() !== 'GET', { timeout: 30000 }).catch(() => null); await click(); const r = await res; await wait(2000); return r ? { status: r.status(), body: await r.json().catch(() => null) } : { status: 0 }; };
      const count = async (t, col, v) => ((await s.from(t).select('id').eq('school_id', me.school_id).eq(col, v)).data || []).length;

      if (todo.includes('exam')) try {
        const paper = async (cls, subject, time, title) => {
          await go('/admin/test-schedule'); await p.locator('#content button.btn-primary').first().click(); await wait(1200);
          await sel('cls', cls); await sel('subject', subject); await sel('kind', 'Mid-Term Exam');
          await d().locator('[name=marks]').fill('75'); await pick(d().locator('[name=date]').first(), DATE); await d().locator('[name=time]').fill(time); await d().locator('[name=dur]').fill('90');
          await d().locator('[name=title]').fill(title); await d().locator('textarea[name=topics]').fill('Units 1 to 5 as covered in class');
          const r = await sent('/api/admin/tests', () => d().locator('button[type=submit]').click());
          return { ...r, msg: await d().locator('.form-error').innerText().catch(() => '') };
        };
        const classes = key === 'A_ADMIN1' ? ['Class One-A', 'Class One-B'] : ['Class One-A', 'Class Four-A'];
        if (!(await count('tests', 'title', `Mid-Term English ${classes[0]}`))) {
          const a = await paper(classes[0], 'English', '08:30', `Mid-Term English ${classes[0]}`); out(a.status > 0 && a.status < 300, 'd3-paper', `${key} 08:30: ${a.status} ${a.msg}`);
          const c = await paper(classes[0], 'Mathematics', '09:00', 'Mid-Term overlap check'); out(c.status === 0 || c.status >= 400, 'd3-paper-class-clash', `${key} 09:00 same class: ${c.status || 'refused'} ${c.msg}`); await shot(p, `d3-${key}-class-clash`);
          const e = await paper(classes[0], 'Mathematics', '10:00', `Mid-Term Mathematics ${classes[0]}`); out(e.status > 0 && e.status < 300, 'd3-paper-back-to-back', `${key} 10:00 after 08:30 to 10:00: ${e.status} ${e.msg}`);
          const f = await paper(classes[1], 'English', '08:30', `Mid-Term English ${classes[1]}`); out(f.status > 0 && f.status < 300, 'd3-paper-other-room', `${key} other class, other room, same time: ${f.status} ${f.msg}`);
        }
      } catch (e) { out(false, 'd3-exam', `${key}: ${e.message.replace(/\s+/g, ' ').slice(0, 300)}`); await shot(p, `d3-fail-${key}-exam`); }

      if (todo.includes('expense')) try {
        for (const [type, desc, vendor, amount, qty] of [['Running cost', 'Electricity bill for December', key === 'A_ADMIN1' ? 'LESCO' : 'IESCO', '48500'], ['One-time purchase', 'Student desks for Class One', 'Rehman Furniture House', '6500', '10']]) {
          const table = type === 'Running cost' ? 'expenses' : 'assets'; const col = table === 'assets' ? 'name' : 'title';
          if (await count(table, col, desc)) continue;
          await go('/admin/expenses'); await p.locator('#content button.btn-primary').first().click(); await wait(1200);
          await d().locator('button.rcard', { hasText: type }).click(); await wait(400);
          await d().locator('[name=desc]').fill(desc); await d().locator('[name=vendor]').fill(vendor); await d().locator('[name=amount]').fill(amount); if (qty) await d().locator('[name=qty]').fill(qty);
          const r = await sent('/api/admin/expenses-assets', () => d().locator('button[type=submit]').click());
          out(r.status > 0 && r.status < 300 && (await count(table, col, desc)) === 1, 'd3-expense', `${key} ${type} PKR ${amount}${qty ? ' x ' + qty : ''}: ${r.status} ${r.body?.error || await d().locator('.form-error').innerText().catch(() => '')}`);
        }
        await go('/admin/expenses'); await shot(p, `d3-${key}-expenses`);
      } catch (e) { out(false, 'd3-expense', `${key}: ${e.message.replace(/\s+/g, ' ').slice(0, 300)}`); await shot(p, `d3-fail-${key}-expense`); }
      if (r0.errs.length) out(false, 'd3-admin-console', `${key}: ${r0.errs.slice(0, 2).join(' | ')}`);
    } catch (e) { out(false, 'd3-admin', `${key}: ${e.message.replace(/\s+/g, ' ').slice(0, 250)}`); }
    await ctx.close();
  }
  await b.close();
})();
