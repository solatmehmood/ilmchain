// Day 3: staff attendance (one absent), salary rules, salary structure, December payroll and one payment.
const { L, logins, wait, shot, choose } = require('./common.cjs'); const g = L.guard('d3-payroll');
const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd3-payroll', m);
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient(); const todo = (process.argv[2] || 'staffatt,rules,salary,generate,pay').split(',');
  const open = async key => { const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(ctx, `/${process.env.ONLY === 'D' ? 'green-valley' : 'crescent-model'}/login`, u[key + '_EMAIL'], u[key + '_PW']); return { ctx, p: r.page }; };
  const staff = (await s.from('profiles').select('id,full_name,campus_id').eq('email', u[(process.env.ONLY === 'D' ? 'D1' : 'A1') + '_T1_EMAIL']).single()).data;
  const go = async (p, route) => { await p.goto(g.app + route, { waitUntil: 'networkidle', timeout: 60000 }); await wait(3500); };
  const d = p => p.locator('.drawer.open').last();
  const sent = async (p, path, click) => { const res = p.waitForResponse(x => x.url().includes(path) && x.request().method() !== 'GET', { timeout: 30000 }).catch(() => null); await click(); const r = await res; await wait(2500); return r ? { status: r.status(), body: await r.json().catch(() => null), path: new URL(r.url()).pathname } : { status: 0 }; };
  let p;
  try {
    if (todo.includes('staffatt')) {
      const a = await open((process.env.ONLY || 'A') + '_ADMIN1'); p = a.p; await go(p, '/admin/attendance'); await p.locator('#content .segx button, #content .seg button', { hasText: /Staff/ }).first().click(); await wait(2500);
      const row = p.locator('#content tr', { hasText: staff.full_name }).first(); await row.locator('.att-btns button', { hasText: /Absent/ }).click(); await wait(400);
      const r = await sent(p, '/api/admin/staff-attendance', () => p.locator('#content button.btn-primary', { hasText: /Save/i }).first().click());
      out(r.status > 0 && r.status < 300, `staff attendance, ${staff.full_name} absent: ${r.status}`); await shot(p, 'd3-staff-attendance'); await a.ctx.close();
    }
    const a = await open((process.env.ONLY || 'A') + '_ACCT1'); p = a.p;
    const tab = async name => { await go(p, '/accountant/payroll'); await p.locator('#content button', { hasText: new RegExp('^\\s*' + name + '\\s*$') }).first().click(); await wait(2500); };
    if (todo.includes('rules')) {
      await tab('Salary rules'); const before = (await s.from('campus_salary_rules').select('*').eq('campus_id', staff.campus_id)).data;
      if (!before.length) {
        await p.getByRole('button', { name: /Add rule/i }).click(); await wait(600);
        await p.getByLabel('Every how many days').fill('3'); await p.getByLabel('How much to cut').fill('1');
        const r = await sent(p, '/api/accountant/', () => p.locator('#content button[type=submit]').click());
        const after = (await s.from('campus_salary_rules').select('rules,free_absences').eq('campus_id', staff.campus_id)).data[0];
        out(!!after, `salary rules saved: ${r.status} ${JSON.stringify(after)}`);
      }
    }
    if (todo.includes('salary') && !(await s.from('staff_salaries').select('*').eq('campus_id', staff.campus_id)).data.length) {
      await tab('Salary structure'); await p.locator('#content tr', { hasText: staff.full_name }).first().getByRole('button', { name: /Edit Salary/i }).click(); await wait(1500);
      await d(p).locator('[name=baseSalary]').fill('42000'); await d(p).locator('[name=allowances]').fill('3000'); await d(p).locator('[name=defaultDeduction]').fill('500');
      await d(p).locator('.ss-wrap:has([name=deductionType])').click(); await wait(400); await p.locator('.ss-list:visible .ss-opt-lbl').nth(1).click(); await wait(400);
      const r = await sent(p, '/api/accountant/', () => d(p).getByRole('button', { name: /Save/i }).last().click());
      const row = (await s.from('staff_salaries').select('*').eq('campus_id', staff.campus_id)).data; out(row.length === 1, `salary structure: ${r.status} ${r.body?.error || ''} rows ${row.length}`);
    }
    if (todo.includes('generate')) {
      await tab('Monthly payroll'); await p.locator('#content button', { hasText: /Generate Payroll/i }).first().click(); await wait(1500); await shot(p, 'd3-payroll-generate');
      const r = await sent(p, '/api/accountant/', () => d(p).getByRole('button', { name: /Generate/i }).last().click());
      out(r.status > 0 && r.status < 300, `generate ${r.path} ${r.status} ${r.body?.error || ''}`); await shot(p, 'd3-payroll-run');
    }
    if (todo.includes('pay')) {
      await tab('Monthly payroll'); const row = () => p.locator('#content tr', { hasText: staff.full_name }).first();
      await row().getByRole('button', { name: /^\s*Pay\s*$/ }).click(); await wait(2500);
      const v = {}; for (const n of ['baseSalary', 'allowances', 'workingDays', 'absentDays', 'attendanceDeduction']) v[n] = await d(p).locator(`[name=${n}]`).inputValue().catch(() => '?');
      await shot(p, 'd3-pay-drawer'); L.log('INFO', 'd3-payroll', `pay drawer ${JSON.stringify(v)}`);
      const r = await sent(p, '/api/accountant/', () => d(p).locator('button[type=submit][form=edit-payslip-form]').click()); await wait(2000);
      await tab('Monthly payroll'); const again = await row().getByRole('button', { name: /^\s*Pay\s*$/ }).count(); const text = (await row().innerText()).replace(/\s+/g, ' ');
      out(r.status < 300 && r.status > 0 && again === 0, `pay ${r.status} ${r.body?.error || ''}; Pay button left ${again}; row: ${text}`); await shot(p, 'd3-payroll-paid');
    }
    await a.ctx.close();
  } catch (e) { out(false, e.message.replace(/\s+/g, ' ').slice(0, 300)); await shot(p, 'd3-fail-payroll').catch(() => {}); }
  await b.close();
})();
