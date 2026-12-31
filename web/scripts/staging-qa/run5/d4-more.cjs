// Remaining Day 4 and 5 items. Writes go to School C; every changed setting is put back.
const fs = require('fs'); const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d4-more'); const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
const todo = (process.argv[2] || 'phone,empty,sibling,teacher,forgot,export,features,upload,names,search').split(',');
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const open = async (key, slug = 'riverside-academy') => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const r = key === 'SA' ? await L.uiLogin(c, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD) : await L.uiLogin(c, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); return { c, ...r }; };
  const go = async (p, r) => { await p.goto(g.app + r, { waitUntil: 'networkidle', timeout: 60000 }); await wait(4000); };
  const C = (await s.from('schools').select('id,features').eq('slug', 'riverside-academy').single()).data;
  const step = async (name, fn) => { if (todo.includes(name)) try { await fn(); } catch (e) { out(false, 'd4-' + name, e.message.replace(/\s+/g, ' ').slice(0, 300)); } };

  await step('phone', async () => {
    const a = await open('C_ADMIN1'); const p = a.page; const me = async () => (await s.from('profiles').select('phone').eq('email', u.C_ADMIN1_EMAIL).single()).data.phone;
    const was = await me(); await go(p, '/admin/settings');
    const save = async v => { await p.locator('#sg-prof-phone').fill(v); await p.getByRole('button', { name: /Save Changes/i }).first().click(); await wait(3000); };
    if (!was) await save('+92 300 5550123');
    await go(p, '/admin/settings'); await save(''); const toasts = await p.locator('#toasts > *, .toasts > *, .toast').allInnerTexts(); const cleared = await me();
    out(!cleared && toasts.length === 1, 'd4-phone-clear', `stored "${cleared || ''}", toasts ${JSON.stringify(toasts)}`);
    if (was) { await go(p, '/admin/settings'); await save(was); out((await me()) === was, 'd4-phone-clear', 'number put back'); }
    await a.c.close();
  });
  await step('empty', async () => {
    const a = await open('C_ADMIN1'), k = await open('C_ACCT1'), t = await open('C1_T1');
    for (const [x, url] of [[a, '/api/admin/students'], [a, '/api/admin/tests'], [a, '/api/admin/expenses-assets'], [k, '/api/accountant/payments'], [t, '/api/teacher/diary'], [t, '/api/teacher/online-classes']]) { const r = await L.api(x.c, 'POST', url, {}); out(r.status === 400, 'd4-empty', `${url}: ${r.status} ${r.json?.error || ''}`); }
    await go(a.page, '/admin/students'); await a.page.locator('#content button', { hasText: /Add Student/ }).first().click(); await wait(1200);
    await a.page.locator('.drawer.open button[type=submit], .drawer.open .drawer-foot button.btn-primary').last().click(); await wait(1500); const msg = await a.page.locator('.drawer.open .form-error').innerText();
    out(msg.length > 0, 'd4-empty', `empty Add Student form: ${msg}`);
  });
  await step('sibling', async () => {
    const k = await open('C_ACCT1'); const st = (await s.from('students').select('id').eq('school_id', C.id).eq('full_name', 'Areeba Bhatti').single()).data;
    const ch = async () => (await s.from('fee_challans').select('*').eq('student_id', st.id).single()).data; const c = await ch();
    if (c.status === 'Unpaid') { const r = await L.api(k.c, 'PATCH', '/api/accountant/challans', { id: c.id, discount_type: 'Sibling', discount_amount_pkr: 350 }); const n = await ch(); out(r.status === 200 && n.discount_type === 'Sibling' && n.discount_amount_pkr === 350, 'd4-sibling', `${r.status} ${r.json?.error || ''}; ${n.discount_type} ${n.discount_amount_pkr}`); }
  });
  await step('teacher', async () => {
    const a = await open('C_ADMIN1'), t = await open('C1_T1'); const sec = (await s.from('classes_sections').select('id,teacher_id').eq('school_id', C.id).single()).data;
    const seen = async () => { const r = await L.api(t.c, 'GET', '/api/admin/students'); return (r.json?.students || r.json?.data?.students || []).length; };
    const before = await seen();
    try { const r = await L.api(a.c, 'PATCH', '/api/admin/classes', { class_id: sec.id, teacher_id: null }); const none = await seen(); out(r.status === 200 && before > 0 && none === 0, 'd4-teacher', `class teacher removed: ${r.status}; students seen ${before} then ${none}`); }
    finally { const r = await L.api(a.c, 'PATCH', '/api/admin/classes', { class_id: sec.id, teacher_id: sec.teacher_id }); out(r.status === 200 && (await seen()) === before, 'd4-teacher', `class teacher put back: ${r.status}`); }
  });
  await step('forgot', async () => {
    const link = await s.auth.admin.generateLink({ type: 'recovery', email: u.C1_P3_EMAIL }); const temp = 'Aa1-' + require('crypto').randomBytes(9).toString('hex');
    const c = await L.newContext(b); const p = await c.newPage(); await p.goto(`${g.app}/reset-password?from=/riverside-academy/login&token_hash=${link.data.properties.hashed_token}`, { waitUntil: 'networkidle' }); await wait(4000);
    const boxes = p.locator('input[type=password]'); await boxes.nth(0).fill(temp); await boxes.nth(1).fill(temp); await p.locator('button[type=submit]').click(); await wait(5000); await shot(p, 'd4-reset');
    const anon = L.anonClient(); const ok = !(await anon.auth.signInWithPassword({ email: u.C1_P3_EMAIL, password: temp })).error; out(ok, 'd4-forgot', `reset link sets a new password: ${ok}`);
    if (ok) { const n = await L.newContext(b); await L.uiLogin(n, '/riverside-academy/login', u.C1_P3_EMAIL, temp); const r = await L.api(n, 'POST', '/api/auth/password', { currentPassword: temp, newPassword: u.C1_P3_PW }); out(r.status === 200, 'd4-forgot', `old password put back: ${r.status}`); }
  });
  await step('export', async () => {
    for (const [key, slug, url, term] of [['A_OWNER', 'crescent-model', '/owner/staff', 'Amna'], ['A_ACCT1', 'crescent-model', '/accountant/payroll', 'Shahid'], ['SA', '', '/super-admin/schools', 'Riverside']]) {
      const a = await open(key, slug); const p = a.page; await go(p, url);
      await p.locator('#content input[type=search]:visible, #content input[placeholder*="Search" i]:visible').first().fill(term); await wait(2500); const shown = await p.locator('#content table tbody tr:visible').filter({ hasNotText: /No .* match/i }).count();
      const dl = p.waitForEvent('download', { timeout: 15000 }); await p.locator('#content button:visible', { hasText: /^\s*Export/ }).first().click(); await wait(1000);
      const opts = p.locator('.drawer.open button.btn-primary:visible'); if (await opts.count()) await opts.last().click();
      const lines = fs.readFileSync(await (await dl).path(), 'utf8').trim().split('\n'); const hit = lines.slice(1).filter(l => l.includes(term)).length;
      out(shown > 0 && lines.length - 1 === shown && hit === shown, 'd4-export', `${url} "${term}": ${shown} on screen, ${lines.length - 1} in file, ${hit} matching`); await a.c.close();
    }
  });
  await step('features', async () => {
    const sa = await open('SA'); const url = `/api/super-admin/schools/${C.id}`; const cls = (await s.from('students').select('id').eq('school_id', C.id).limit(1).single()).data;
    try {
      const r = await L.api(sa.c, 'PATCH', url, { features: { attendance: false, exams: false } }); await wait(3000);
      const t = await open('C1_T1'); const at = await L.api(t.c, 'POST', '/api/teacher/attendance', { att_date: '2026-12-31', entries: [{ student_id: cls.id, status: 'Present' }] }); const ex = await L.api(t.c, 'POST', '/api/teacher/exam-marks', { term: 'Final Term', subject: 'English', entries: [{ student_id: cls.id, obtained_marks: 50 }] });
      out(r.status === 200 && at.status === 403 && ex.status === 403, 'd4-features', `attendance ${at.status} ${at.json?.error || ''}; exams ${ex.status} ${ex.json?.error || ''}`);
    } finally { const back = await L.api(sa.c, 'PATCH', url, { features: { attendance: C.features?.attendance !== false, exams: C.features?.exams !== false } }); out(back.status === 200, 'd4-features', `put back: ${back.status}`); }
  });
  await step('upload', async () => {
    const t = await open('C1_T1'); const own = await open('C_OWNER');
    for (const [name, x, url, body] of [['picture, text file', t, '/api/auth/me', { avatarUrl: 'data:text/html;base64,PGI+aGk8L2I+' }], ['picture, 300,000 characters', t, '/api/auth/me', { avatarUrl: 'data:image/png;base64,' + 'A'.repeat(300000) }], ['logo, text file', own, '/api/admin/branding', { logo_url: 'data:text/html;base64,PGI+aGk8L2I+' }], ['logo, 600,000 characters', own, '/api/admin/branding', { logo_url: 'data:image/png;base64,' + 'A'.repeat(600000) }]]) { const r = await L.api(x.c, 'PATCH', url, body); out(r.status === 400, 'd4-upload', `${name}: ${r.status} ${r.json?.error || ''}`); }
  });
  await step('names', async () => {
    const a = await open('C_ADMIN1'); const name = 'محمد ارسلان قریشی';
    const long = await L.api(a.c, 'POST', '/api/admin/students', { full_name: 'Muhammad Abdul Rehman '.repeat(6), class_name: 'Class Two-A', guardian_name: 'Kamran Qureshi' }); out(long.status === 400, 'd4-names', `name over 120 characters: ${long.status} ${long.json?.error || ''}`);
    if (!(await s.from('students').select('id').eq('school_id', C.id).eq('full_name', name)).data.length) { const r = await L.api(a.c, 'POST', '/api/admin/students', { full_name: name, class_name: 'Class Two-A', guardian_name: 'کامران قریشی', guardian_phone: '+92 302 5550147' }); out(r.status === 201 || r.status === 200, 'd4-names', `Urdu name admitted: ${r.status} ${r.json?.error || ''}`); }
    await go(a.page, '/admin/students'); await a.page.locator('#content input[type=search], #content input[placeholder*="Search" i]').first().fill('ارسلان'); await wait(2000); await shot(a.page, 'd4-urdu'); out((await a.page.locator('#content table tbody').innerText()).includes(name), 'd4-names', 'Urdu name found by search');
  });
  await step('search', async () => {
    for (const [key, slug, term, want] of [['A_OWNER', 'crescent-model', 'Staff Directory', '/owner/staff'], ['A_ADMIN1', 'crescent-model', 'Students', '/admin/students'], ['A_ACCT1', 'crescent-model', 'Payroll', '/accountant/payroll'], ['A1_T1', 'crescent-model', 'Attendance', '/teacher/attendance'], ['A1_P1', 'crescent-model', 'Fees', '/parent/fees'], ['SA', '', 'Revenue', '/super-admin/revenue']]) {
      const a = await open(key, slug); const p = a.page; await wait(2000); await p.keyboard.press('Control+k'); await wait(800); const box = p.locator('#cmdk input').first(); await box.fill(term); await wait(800); await box.press('Enter'); await wait(3000);
      out(new URL(p.url()).pathname === want && !a.errs.length, 'd4-search', `${key}: Ctrl+K "${term}" opens ${new URL(p.url()).pathname}`); await a.c.close();
    }
  });
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
