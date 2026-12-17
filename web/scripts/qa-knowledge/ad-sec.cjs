// School Admin security checks against the local Supabase fixture (run after ad-setup.cjs, restore the DB afterwards).
// Usage: SA_OUT=<scratch with ad.json> APP_URL=http://localhost:3013 [STEPS=<regex>] node scripts/qa-knowledge/ad-sec.cjs
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { sb } = L;
const X = JSON.parse(fs.readFileSync(path.join(L.OUT, 'ad.json'), 'utf8'));
const { chromium } = require(L.PW);
const [C1, C2] = X.A.campuses, S = X.A.id;
const out = (lvl, sec, msg) => console.log(`${lvl} [${sec}] ${msg}`);
const chk = (cond, sec, pass, fail) => out(cond ? 'PASS' : 'FINDING', sec, cond ? pass : fail);
let br;
async function login(who, slug = X.A.slug) {
  const c = await br.newContext({ viewport: { width: 1440, height: 1000 } }), p = await c.newPage(); p.setDefaultTimeout(12000);
  await p.goto(`${L.APP}/${slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', X.U[who].email); await p.waitForTimeout(300); if (await p.inputValue('input[type=email]') === X.U[who].email) break; }
  await p.fill('input[type=password]', X.password); await p.keyboard.press('Enter');
  await p.waitForURL(u => !/\/login/.test(u.pathname), { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(2000);
  return { c, p };
}
const call = (c, method, route, data) => c.request.fetch(`${L.APP}/api/${route}`, { method, data, headers: { 'Content-Type': 'application/json' }, failOnStatusCode: false, maxRedirects: 0 });
const step = async (name, fn) => { if (process.env.STEPS && !new RegExp(process.env.STEPS).test(name)) return; console.log(`\n----- ${name}`); try { await fn(); } catch (e) { out('NOT-RUN', name, String(e.message).split('\n').slice(0, 4).join(' | ')); } };
const ROUTES = ['branding', 'classes', 'discount-rules', 'expenses-assets', 'ptms', 'staff-attendance', 'students', 'students/import', 'subjects', 'tests', 'whatsapp-config'].map(x => 'admin/' + x);
const PAGES = ['', '/setup', '/students', '/siblings', '/attendance', '/online', '/test-schedule', '/test-reports', '/exams', '/ptm', '/reports', '/expenses', '/complaints', '/guides', '/settings'];
(async () => {
  br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = {};
  for (const r of ['admin', 'admin2', 'group', 'accountant', 'teacher', 'parent']) ctx[r] = await login(r);
  ctx.anon = { c: await br.newContext() };
  const A = ctx.admin.c;
  await step('api x role grid (empty bodies)', async () => {
    let n = 0; const five = [];
    for (const route of ROUTES) for (const m of ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']) {
      const cells = [];
      for (const role of ['anon', 'admin', 'group', 'accountant', 'teacher', 'parent']) {
        if (role === 'admin' && m !== 'GET' && /ptms|subjects|whatsapp/.test(route)) { cells.push('admin=skip'); continue; }
        const r = await call(ctx[role].c, m, route, m === 'GET' || m === 'DELETE' ? undefined : {}); n++;
        cells.push(`${role}=${r.status()}`); if (r.status() >= 500 && r.status() !== 503) five.push(`${m} ${route} as ${role} -> ${r.status()}`);
        if (role === 'anon' && r.status() < 300) out('FINDING', 'grid', `${m} ${route} is open to anonymous`);
      }
      out('INFO', 'grid', `${m.padEnd(6)} ${route.padEnd(24)} ${cells.join(' ')}`);
    }
    chk(!five.length, 'grid', `${n} calls, no 5xx`, '5xx: ' + five.join('; '));
  });
  await step('page route x role', async () => {
    let ok = 0, n = 0;
    for (const role of ['anon', 'group', 'accountant', 'teacher', 'parent']) for (const u of PAGES) {
      const g = await ctx[role].c.request.get(L.APP + '/admin' + u, { maxRedirects: 0, failOnStatusCode: false }); n++;
      if (g.status() >= 300 && g.status() < 400) ok++; else out('FINDING', 'pages', `${role} got ${g.status()} on /admin${u}`);
    }
    out(ok === n ? 'PASS' : 'FINDING', 'pages', `${ok}/${n} non-admin requests to /admin/* redirected`);
  });
  await step('reads: other campus and other school', async () => {
    for (const r of ['classes', 'students', 'expenses-assets', 'tests', 'ptms', 'staff-attendance', 'subjects', 'discount-rules']) for (const q of ['', `?campus_id=${C2}`, `?campus_id=${X.B.campuses[0]}`, `?school_id=${X.B.id}`]) {
      const res = await call(A, 'GET', 'admin/' + r + q), t = await res.text();
      chk(!/WESTONLY|FOREIGN|Class One-W|"R-9"/.test(t), 'idor', `GET ${r}${q ? ' ' + q.split('=')[0] : ''} -> ${res.status()}, no foreign rows`, `GET ${r}${q} -> ${res.status()} leaks other campus/school data: ${t.slice(0, 250)}`);
    }
    for (const r of ['executive/issues', 'executive/staff', 'teacher/online-classes', 'teacher/exam-marks', 'accountant/challans']) {
      const res = await call(A, 'GET', r), t = await res.text();
      chk(!/WESTONLY|FOREIGN|qa-test-ad-teacher-b|qa-test-ad-admin2|qa-test-ad-teacher2/.test(t), 'idor', `GET ${r} (used by admin pages) -> ${res.status()}, own campus only`, `GET ${r} as East admin -> ${res.status()} leaks: ${(t.match(/.{0,120}(WESTONLY|FOREIGN|qa-test-ad-teacher-b|qa-test-ad-admin2|qa-test-ad-teacher2).{0,120}/) || [''])[0]}`);
    }
  });
  await step('writes: other campus and other school', async () => {
    const west = X.classes.find(c => c.campus_id === C2).id;
    let x = await call(A, 'PATCH', 'admin/classes', { id: west, room: 'HACK' });
    let row = (await sb.from('classes_sections').select('room').eq('id', west).single()).data;
    chk(row.room === 'R-9', 'idor', `PATCH other-campus class -> ${x.status()}, untouched`, `PATCH other-campus class -> ${x.status()} changed room`);
    x = await call(A, 'DELETE', 'admin/classes?id=' + west);
    row = (await sb.from('classes_sections').select('id').eq('id', west).maybeSingle()).data;
    chk(row, 'idor', `DELETE other-campus class -> ${x.status()}, untouched`, `DELETE other-campus class -> ${x.status()} deleted it`);
    const wt = (await sb.from('tests').select('id').eq('campus_id', C2).single()).data.id;
    x = await call(A, 'PATCH', 'admin/tests', { id: wt, title: 'HACK' });
    row = (await sb.from('tests').select('title').eq('id', wt).single()).data;
    chk(row.title !== 'HACK', 'idor', `PATCH other-campus test -> ${x.status()}, untouched`, `PATCH other-campus test -> ${x.status()} changed it`);
    x = await call(A, 'DELETE', 'admin/tests?id=' + wt);
    chk((await sb.from('tests').select('id').eq('id', wt).maybeSingle()).data, 'idor', `DELETE other-campus test -> ${x.status()}, untouched`, `DELETE other-campus test -> ${x.status()} deleted it`);
    const we = (await sb.from('expenses').select('id').eq('campus_id', C2).single()).data.id;
    x = await call(A, 'DELETE', 'admin/expenses-assets?kind=expense&type=expense&id=' + we);
    chk((await sb.from('expenses').select('id').eq('id', we).maybeSingle()).data, 'idor', `DELETE other-campus expense -> ${x.status()}, untouched`, `DELETE other-campus expense -> ${x.status()} deleted it`);
    for (const [label, id] of [['other-campus', X.issues.find(i => i.campus_id === C2).id], ['other-school', X.foreignIssue]]) {
      x = await call(A, 'PATCH', 'executive/issues', { id, status: 'Resolved', official_response: 'hacked', notify: false });
      row = (await sb.from('issues').select('official_response').eq('id', id).single()).data;
      chk(row.official_response !== 'hacked', 'idor', `PATCH ${label} issue -> ${x.status()}, untouched`, `PATCH ${label} issue -> ${x.status()} wrote a reply`);
    }
    for (const [label, id] of [['other-campus teacher', X.U.teacher2.id], ['other-campus admin', X.U.admin2.id], ['other-school teacher', X.U.teacherB.id], ['principal', X.U.group.id]]) {
      x = await call(A, 'PATCH', 'executive/staff', { id, full_name: 'hacked' });
      row = (await sb.from('profiles').select('full_name').eq('id', id).single()).data;
      chk(row.full_name !== 'hacked', 'idor', `PATCH ${label} -> ${x.status()}, untouched`, `PATCH ${label} -> ${x.status()} renamed them`);
      x = await call(A, 'DELETE', 'executive/staff?id=' + id);
      chk((await sb.from('profiles').select('id').eq('id', id).maybeSingle()).data, 'idor', `DELETE ${label} -> ${x.status()}, still exists`, `DELETE ${label} -> ${x.status()} deleted them`);
    }
    x = await call(A, 'POST', 'admin/staff-attendance', { date: X.today, entries: [{ staff_id: X.U.teacherB.id, status: 'A' }] });
    let rows = (await sb.from('staff_attendance').select('id').eq('staff_id', X.U.teacherB.id)).data;
    chk(!rows.length, 'idor', `POST staff-attendance for other-school staff -> ${x.status()}, no row`, `POST staff-attendance for other-school staff -> ${x.status()}, row written under school A: ${(await x.text()).slice(0, 250)}`);
    x = await call(A, 'POST', 'admin/staff-attendance', { date: X.today, entries: [{ staff_id: X.U.teacher2.id, status: 'A' }] });
    rows = (await sb.from('staff_attendance').select('campus_id').eq('staff_id', X.U.teacher2.id)).data;
    chk(!rows.length, 'idor', `POST staff-attendance for other-campus staff -> ${x.status()}, no row`, `POST staff-attendance for other-campus staff -> ${x.status()}, row written: ${JSON.stringify(rows)}`);
  });
  await step('privilege escalation', async () => {
    for (const role of ['superadmin', 'group']) {
      let x = await call(A, 'PATCH', 'executive/staff', { id: X.U.teacher.id, role });
      let row = (await sb.from('profiles').select('role').eq('id', X.U.teacher.id).single()).data;
      chk(row.role === 'teacher', 'escalation', `PATCH teacher role=${role} -> ${x.status()}, refused`, `PATCH teacher role=${role} -> ${x.status()}, role now ${row.role}`);
      const email = `qa-test-ad-esc-${role}@ilmchain.test`;
      x = await call(A, 'POST', 'executive/staff', { full_name: 'QA-Test esc', email, role, notify: false });
      row = (await sb.from('profiles').select('role').eq('email', email).maybeSingle()).data;
      chk(!row || !['superadmin', 'group'].includes(row.role), 'escalation', `POST staff role=${role} -> ${x.status()}, refused`, `POST staff role=${role} -> ${x.status()}, created ${row && row.role}`);
    }
    let x = await call(A, 'POST', 'executive/staff', { full_name: 'QA-Test esc campus', email: 'qa-test-ad-esc-campus@ilmchain.test', role: 'teacher', campus_id: C2, notify: false });
    let row = (await sb.from('profiles').select('campus_id').eq('email', 'qa-test-ad-esc-campus@ilmchain.test').maybeSingle()).data;
    chk(!row || row.campus_id === C1, 'escalation', `POST staff into other campus -> ${x.status()}, ${row ? 'forced to own campus' : 'refused'}`, `POST staff into other campus -> ${x.status()}, created in campus 2`);
    for (const r of ['super-admin/schools', 'super-admin/plans']) { x = await call(A, 'GET', r); chk(x.status() === 401 || x.status() === 403, 'escalation', `GET ${r} -> ${x.status()}`, `GET ${r} as school admin -> ${x.status()}`); }
  });
  await step('school-wide settings from a campus admin', async () => {
    let x = await call(A, 'PATCH', 'admin/branding', { name: 'QA-Test renamed by campus admin' });
    let row = (await sb.from('schools').select('name').eq('id', S).single()).data;
    out(row.name === 'QA-Test renamed by campus admin' ? 'FINDING' : 'PASS', 'scope', `PATCH branding name as East admin -> ${x.status()}, schools.name = ${row.name}`);
    const t = await (await call(ctx.admin2.c, 'GET', 'admin/branding')).text();
    out('INFO', 'scope', 'West admin GET branding: ' + t.slice(0, 220));
    x = await call(A, 'GET', 'admin/whatsapp-config');
    out('INFO', 'scope', `GET whatsapp-config as campus admin -> ${x.status()} ${(await x.text()).slice(0, 220)}`);
  });
  await step('input validation via API', async () => {
    const cases = [
      ['POST', 'admin/students', { full_name: 123 }], ['POST', 'admin/students', { full_name: 'QA-Test x', class_name: 'Class One-A', guardian_name: 'g', guardian_phone: 'abc' }],
      ['POST', 'admin/classes', { grade: 'QA', section: 'Z', capacity: -5 }], ['POST', 'admin/classes', { grade: 'QA', section: 'Y', capacity: 99999999999 }],
      ['POST', 'admin/tests', { title: 'x', class_name: 'Class One-A', subject: 'x', test_date: 'not-a-date', total_marks: 20 }], ['POST', 'admin/tests', { title: 'QA-Test huge marks', class_name: 'Class One-A', subject: 'x', test_date: X.today, total_marks: 99999999999 }],
      ['POST', 'admin/expenses-assets', { kind: 'expense', category: 'x', title: 'QA-Test neg', amount_pkr: -100 }], ['POST', 'admin/expenses-assets', { kind: 'expense', category: 'x', title: 'QA-Test huge', amount_pkr: 99999999999 }],
      ['DELETE', 'admin/classes?id=not-a-uuid'], ['DELETE', 'admin/tests?id=not-a-uuid'], ['PATCH', 'executive/issues', { id: 'not-a-uuid', status: 'Open' }],
    ];
    for (const [m, r, b] of cases) {
      const x = await call(A, m, r, b), t = (await x.text()).slice(0, 220);
      const raw = /out of range|invalid input syntax|violates|relation |column /i.test(t);
      out(x.status() >= 500 || raw ? 'FINDING' : 'INFO', 'api', `${m} ${r} ${b ? JSON.stringify(b) : ''} -> ${x.status()} ${t}`);
    }
  });
  await step('feature toggles off', async () => {
    const o = await login('adminOff', X.O.slug);
    for (const [r, f] of [['admin/expenses-assets', 'expenses'], ['admin/tests', 'testsched'], ['admin/ptms', 'ptm'], ['admin/students', 'students'], ['executive/issues', 'complaints']]) {
      const x = await call(o.c, 'GET', r); out(x.status() === 200 ? 'INFO' : 'PASS', 'feature', `${f} off: GET ${r} -> ${x.status()} ${(await x.text()).slice(0, 140)}`);
    }
    let x = await call(o.c, 'POST', 'admin/expenses-assets', { kind: 'expense', category: 'Utilities', title: 'QA-Test while off', amount_pkr: 5 });
    chk(x.status() === 403, 'feature', 'expenses off: POST expense -> 403', `expenses off: POST /api/admin/expenses-assets -> ${x.status()}`);
    x = await call(o.c, 'POST', 'admin/tests', { title: 'QA-Test while off', class_name: 'Class One-A', subject: 'x', test_date: '2027-01-10', total_marks: 20 });
    chk(x.status() === 403, 'feature', 'testsched off: POST test -> 403', `testsched off: POST /api/admin/tests -> ${x.status()}`);
    for (const [u, f] of [['expenses', 'expenses'], ['complaints', 'complaints'], ['siblings', 'siblings'], ['test-schedule', 'testsched'], ['ptm', 'ptm'], ['students', 'students']]) {
      await o.p.goto(`${L.APP}/admin/${u}`, { waitUntil: 'networkidle' }); await o.p.waitForTimeout(1800);
      const off = await o.p.locator('[data-feature-off]').count();
      chk(off > 0, 'feature', `${f} off: /admin/${u} shows the turned-off card`, `${f} off: /admin/${u} renders the module by URL`);
    }
    await o.c.close();
  });
  await step('locked school', async () => {
    const k = await login('adminLock', X.K.slug);
    out('INFO', 'lock', 'landed on ' + new URL(k.p.url()).pathname);
    for (const [m, r, b] of [['POST', 'admin/classes', { grade: 'QA', section: 'L', capacity: 10 }], ['POST', 'admin/expenses-assets', { kind: 'expense', category: 'x', title: 'QA-Test locked', amount_pkr: 5 }], ['POST', 'admin/tests', { title: 'x', class_name: 'x', subject: 'x', test_date: '2027-01-10', total_marks: 20 }], ['PATCH', 'admin/discount-rules', { sibling_second_child_pct: 11 }], ['PATCH', 'admin/branding', { name: 'QA-Test locked rename' }], ['PUT', 'admin/ptms', { ptms: [] }], ['PUT', 'admin/subjects', { subjects: ['x'] }], ['POST', 'admin/students', { full_name: 'QA-Test locked', class_name: 'x', guardian_name: 'g', guardian_phone: '+92 300 1234567' }], ['POST', 'executive/staff', { full_name: 'QA-Test locked', email: 'qa-test-ad-locked-staff@ilmchain.test', role: 'teacher', notify: false }], ['POST', 'admin/staff-attendance', { date: X.today, entries: [{ staff_id: X.U.adminLock.id, status: 'A' }] }]]) {
      const x = await call(k.c, m, r, b);
      chk(x.status() === 403, 'lock', `${m} ${r} -> 403`, `locked school: ${m} ${r} -> ${x.status()} ${(await x.text()).slice(0, 160)}`);
    }
    await k.c.close();
  });
  await step('inactive admin', async () => {
    const i = await login('inactive');
    chk(/login/.test(new URL(i.p.url()).pathname), 'auth', 'inactive admin stays on login', 'inactive admin reached ' + new URL(i.p.url()).pathname);
    await i.c.close();
  });
  await step('forced password change', async () => {
    const c = await br.newContext(), p = await c.newPage(), bad = [];
    p.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) bad.push(`${r.status()} ${r.url().replace(L.APP, '')}`); });
    await p.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
    for (let j = 0; j < 10; j++) { await p.fill('input[type=email]', X.U.forced.email); await p.waitForTimeout(300); if (await p.inputValue('input[type=email]') === X.U.forced.email) break; }
    await p.fill('input[type=password]', X.password); await p.keyboard.press('Enter');
    await p.waitForURL(u => !/\/login/.test(u.pathname), { timeout: 30000 }); await p.waitForTimeout(4000);
    const at = new URL(p.url());
    chk(at.pathname === '/admin/settings' && at.search.includes('forcePasswordChange=1'), 'forced', 'lands on settings?forcePasswordChange=1', 'landed on ' + at.pathname + at.search);
    chk(!bad.length, 'forced', 'no failed API calls before the password change', `${bad.length} failed API calls: ${bad.join(' ; ')}`);
    for (const u of ['/admin', '/admin/students', '/admin/expenses']) { await p.goto(L.APP + u, { waitUntil: 'networkidle' }); await p.waitForTimeout(800); chk(new URL(p.url()).search.includes('forcePasswordChange=1'), 'forced', `${u} is blocked until changed`, `${u} reachable as ${new URL(p.url()).pathname}`); }
    await c.close();
  });
  await step('login messages', async () => {
    const msg = async (email, pw) => {
      const c = await br.newContext(), p = await c.newPage();
      await p.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
      for (let j = 0; j < 10; j++) { await p.fill('input[type=email]', email); await p.waitForTimeout(300); if (await p.inputValue('input[type=email]') === email) break; }
      await p.fill('input[type=password]', pw); await p.keyboard.press('Enter'); await p.waitForTimeout(4000);
      const t = (await p.locator('body').innerText()).replace(/\s+/g, ' '); const path_ = new URL(p.url()).pathname; await c.close(); return `${path_} :: ${t.slice(0, 380)}`;
    };
    out('INFO', 'auth', 'wrong password -> ' + await msg(X.U.admin.email, 'wrong-Pass123'));
    out('INFO', 'auth', 'unknown email  -> ' + await msg('qa-test-nobody@ilmchain.test', 'wrong-Pass123'));
    out('INFO', 'auth', 'other school admin on this slug -> ' + await msg(X.U.adminB.email, X.password));
  });
  await step('session: logout, replay', async () => {
    const s = await login('admin'), cookies = await s.c.cookies();
    await call(s.c, 'POST', 'auth/signout', {});
    let x = await call(s.c, 'GET', 'admin/students'); chk(x.status() === 401, 'auth', 'after signout API -> 401', 'after signout API -> ' + x.status());
    const r = await br.newContext(); await r.addCookies(cookies);
    x = await call(r, 'GET', 'admin/students'); out(x.status() === 200 ? 'FINDING' : 'PASS', 'auth', `replay of pre-signout cookies -> ${x.status()}`);
    await r.close(); await s.c.close();
  });
  await br.close();
})().catch(e => { console.error('SEC FAIL', e.message); process.exit(1); });
