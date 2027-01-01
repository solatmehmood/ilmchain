// Staging pass over items fixed on 2026-12-30 but never checked there, plus January payroll. School C unless noted.
const { L, mail, save, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d6'); const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
const todo = (process.argv[2] || 'names,import,results,promo,payroll').split(',');
(async () => {
  const b = await L.launch(); const s = L.serviceClient();
  const open = async (key, slug = 'crescent-model') => { const u = logins(); const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(c, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); return { c, ...r }; };
  const go = async (p, r) => { await p.goto(g.app + r, { waitUntil: 'networkidle', timeout: 60000 }); await wait(4500); };
  const text = async p => (await p.locator('#content').innerText()).replace(/\s+/g, ' ');
  const step = async (name, fn) => { if (todo.includes(name)) try { await fn(); } catch (e) { out(false, 'd6-' + name, e.message.replace(/\s+/g, ' ').slice(0, 300)); } };

  await step('names', async () => {
    const a = await open('A_ADMIN1'); const t1 = (await s.from('profiles').select('id,full_name,campus_id,school_id').eq('email', logins().A1_T1_EMAIL).single()).data;
    let same = (await s.from('profiles').select('id,email').eq('school_id', t1.school_id).eq('campus_id', t1.campus_id).eq('role', 'teacher').eq('full_name', t1.full_name)).data;
    if (same.length < 2) {
      const email = mail('amna.rauf2'); const r = await L.api(a.c, 'POST', '/api/executive/staff', { full_name: t1.full_name, email, role: 'teacher', phone: '0301 4457820' });
      const pw = r.json?.login?.tempPassword || r.json?.tempPassword || r.json?.data?.tempPassword; if (pw) save('A1_T4', email, pw);
      out(r.status < 300 && !!pw, 'd6-names', `second teacher ${t1.full_name}: ${r.status} ${r.json?.error || ''}; password returned ${!!pw}`);
    }
    await go(a.page, '/admin/staff'); const n = await a.page.locator('#content tr', { hasText: t1.full_name }).count(); await shot(a.page, 'd6-staff-same-name');
    const cls = (await s.from('classes_sections').select('grade,section,teacher_id').eq('school_id', t1.school_id).eq('teacher_id', t1.id)).data;
    out(n === 2 && cls.length === 1, 'd6-names', `staff list rows with the name ${n}; class teacher still the first account: ${cls.map(c => c.grade + '-' + c.section)}`);
    if (!logins().A1_T4_PW) { const t4 = (await s.from('profiles').select('id,email').eq('school_id', t1.school_id).eq('full_name', t1.full_name).neq('id', t1.id).single()).data; const pw = 'Aa1-' + require('crypto').randomBytes(9).toString('base64url'); const r = await s.auth.admin.updateUserById(t4.id, { password: pw }); if (r.error) throw r.error; save('A1_T4', t4.email, pw); }
    const two = await open('A1_T4'); const list = (await L.api(two.c, 'GET', '/api/admin/ptms')).json?.ptms || []; const theirs = list.filter(x => x.teacher === t1.full_name);
    const key = `ptms:${t1.school_id}:${t1.campus_id}`; const stored = async () => JSON.stringify((await s.from('platform_settings').select('value').eq('key', key).single()).data.value);
    const before = await stored(); const r = await L.api(two.c, 'PUT', '/api/admin/ptms', { ptms: list.map(x => ({ ...x, agenda: 'Changed by the other teacher' })) });
    out(theirs.length > 0 && theirs.every(x => x.mine === false) && (await stored()) === before, 'd6-names', `meetings under the name ${theirs.length}, marked mine ${theirs.filter(x => x.mine).length}; edit by the second account: ${r.status}, stored list unchanged ${(await stored()) === before}`);
    await go(two.page, '/teacher/ptm'); await shot(two.page, 'd6-ptm-other'); L.log('INFO', 'd6-names', `second teacher screen: ${(await text(two.page)).slice(0, 220)}`);
    const st = (await s.from('students').select('full_name,class_name').eq('school_id', t1.school_id).eq('full_name', 'Ahmad Khan').single()).data;
    await go(a.page, '/admin/students'); await a.page.locator('#content button', { hasText: /Add Student/ }).first().click(); await wait(1500); const d = a.page.locator('.drawer.open').last();
    await d.locator('input[type=text]:visible, input:not([type]):visible').first().fill(st.full_name); const box = d.locator('.ss-wrap').first();
    let warn = d.getByText(/is already in/); if (!(await warn.count())) { for (const w of await d.locator('.ss-wrap').all()) { await w.click(); await wait(300); const o = a.page.locator('.ss-list:visible .ss-opt-lbl', { hasText: new RegExp('^\\s*' + st.class_name + '\\s*$') }); if (await o.count()) { await o.first().click(); break; } await w.click(); } await wait(600); }
    await shot(a.page, 'd6-duplicate-student'); out(await warn.count() > 0, 'd6-names', `Add Student "${st.full_name}" in ${st.class_name}: warning shown ${await warn.count() > 0} (not saved)`);
  });

  await step('import', async () => {
    const a = await open('C_ADMIN1', 'riverside-academy'); const sid = (await s.from('schools').select('id').eq('slug', 'riverside-academy').single()).data.id;
    const count = async () => (await s.from('students').select('id', { count: 'exact', head: true }).eq('school_id', sid)).count;
    const n = await count(); const row = { rowNum: 2, full_name: 'Bilal Sheikh', class_name: 'Class Two-A', guardian_name: 'Naveed Sheikh', guardian_email: mail('naveed.sheikh'), guardian_phone: 'abc' };
    const r = await L.api(a.c, 'POST', '/api/admin/students/import', { rows: [row] });
    out(await count() === n && /phone/i.test(JSON.stringify(r.json)), 'd6-import', `bad phone by API: ${r.status} ${JSON.stringify(r.json).slice(0, 160)}; students ${n} then ${await count()}`);
    const p = a.page; await go(p, '/admin/students'); await p.locator('#content button', { hasText: /Import Students/ }).first().click(); await wait(1500);
    await p.locator('.drawer.open input[type=file]').setInputFiles({ name: 'students.csv', mimeType: 'text/csv', buffer: Buffer.from('Name,Class,Guardian Name,Guardian Email,Guardian Phone\nBilal Sheikh,Class Two-A,Naveed Sheikh,' + row.guardian_email + ',abc\n') }); await wait(2000);
    const t = (await p.locator('.drawer.open').last().innerText()).replace(/\s+/g, ' '); await shot(p, 'd6-import-preview');
    out(/phone/i.test(t) && await count() === n, 'd6-import', `preview: ${t.slice(0, 300)}`);
  });

  await step('results', async () => {
    const a = await open('A_ADMIN1'); const p = a.page; await go(p, '/admin/exams'); await p.locator('#content .segx button, #content .seg button', { hasText: /^\s*Exams/ }).first().click(); await wait(2500); await p.mouse.click(383, await p.getByRole('button', { name: /^\s*Exams/ }).first().boundingBox().then(b => b.y + 70)); await wait(600); await p.locator('.ss-list:visible .ss-opt-lbl', { hasText: 'Final Term' }).first().click(); await wait(2500); await shot(p, 'd6-results-exams');
    L.log(a.errs.length ? 'FAIL' : 'INFO', 'd6-results', (await text(p)).slice(0, 600));
  });

  await step('promo', async () => {
    const a = await open('C_ADMIN1', 'riverside-academy'); const p = a.page; await go(p, '/admin/promotion'); await shot(p, 'd6-promo-before');
    L.log('INFO', 'd6-promo', `${(await text(p)).slice(0, 400)} | dropdowns ${JSON.stringify(await p.locator('#content .ss-wrap:visible').allInnerTexts())}`);
    const box = p.locator('#content .ss-wrap:visible').first(); const was = (await box.innerText()).trim(); await box.click(); await wait(500);
    const opts = (await p.locator('.ss-list:visible .ss-opt-lbl').allInnerTexts()).map(x => x.trim()); const pick = opts.find(x => x !== was.split('\n')[0]); await p.locator('.ss-list:visible .ss-opt-lbl', { hasText: pick }).first().click(); await wait(600);
    const res = p.waitForResponse(x => x.url().includes('/api/promotion') && x.request().method() === 'POST', { timeout: 40000 });
    await p.locator('#content button, .savebar button', { hasText: /Save Draft/ }).first().click(); const r = await res; await wait(2000); await go(p, '/admin/promotion');
    const now = (await p.locator('#content .ss-wrap:visible').first().innerText()).trim(); await shot(p, 'd6-promo-after');
    out(r.status() < 300 && now.includes(pick), 'd6-promo', `Goes to "${was}" to "${pick}", Save Draft ${r.status()}, after reload "${now}"; options ${opts}`);
  });

  await step('payroll', async () => {
    const a = await open('A_ACCT1'); const me = (await s.from('profiles').select('campus_id').eq('email', logins().A_ACCT1_EMAIL).single()).data;
    const slips = async m => (await s.from('payroll_slips').select('*').eq('campus_id', me.campus_id).eq('payroll_month', m)).data;
    const draft = (await slips('2026-12')).filter(x => x.status !== 'Paid');
    if (draft.length) { const r = await L.api(a.c, 'PATCH', '/api/accountant/payroll', { action: 'pay', ids: draft.map(x => x.id), payment_method: 'Cash' }); const after = await slips('2026-12');
      L.log('INFO', 'd6-payroll', `pay December draft: ${r.status} ${r.json?.error || ''}; ${JSON.stringify(after.map(x => [x.status, x.paid_date, x.net_payable_pkr]))}`);
      out(r.status < 300 ? after.every(x => x.status === 'Paid' && x.payroll_month === '2026-12') : r.status === 400 || r.status === 409, 'd6-payroll', `December ${draft.length} unpaid slip: ${r.status} ${r.json?.error || 'paid, dated 1 Jan, stays December'}`); }
    if (!(await slips('2027-01')).length) { const r = await L.api(a.c, 'POST', '/api/accountant/payroll', { payroll_month: '2027-01' }); L.log('INFO', 'd6-payroll', `generate January: ${r.status} ${r.json?.error || ''}`); }
    const jan = await slips('2027-01'); const sal = (await s.from('staff_salaries').select('*').eq('campus_id', me.campus_id)).data;
    const bad = jan.filter(j => { const x = sal.find(y => y.staff_id === j.staff_id); return !x || j.base_salary_pkr !== x.base_salary_pkr || j.net_payable_pkr !== j.base_salary_pkr + j.allowances_pkr + (j.bonus_pkr || 0) - j.attendance_deduction_pkr - j.other_deduction_pkr; });
    await go(a.page, '/accountant/payroll'); await shot(a.page, 'd6-payroll-jan');
    out(jan.length === sal.length && !bad.length, 'd6-payroll', `January slips ${jan.length} of ${sal.length} salaries, wrong figures ${bad.length}; ${JSON.stringify(jan.map(x => [x.status, x.base_salary_pkr, x.allowances_pkr, x.attendance_deduction_pkr, x.other_deduction_pkr, x.net_payable_pkr]))}; screen: ${(await text(a.page)).slice(0, 250)}`);
  });
  await b.close();
})();
