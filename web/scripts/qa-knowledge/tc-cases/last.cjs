// What parents and admin see, account settings, guides and the bell; promotion confirm and the new year run last.
const K = require('./lib.cjs'); const { F, sb, pkt, must } = { ...K };
const S = K.suite('last');
(async () => {
  const t = await K.as('t1'), P = t.p, t2 = await K.as('t2'), p1 = await K.as('p1'), p2 = await K.as('p2'), admin = await K.as('admin');
  const c5A = F.c['5A'].name, kid = F.s['5A'][0].id;
  const txt = (p) => p.locator('#content').innerText();
  const open = async (who, route) => { await K.go(who.p, route); await K.w(2500); return txt(who.p); };
  const post = async (who, m, u, b) => K.api(who.ctx, m, u, b);
  await S.t('TC-XRL-01', 'Smoke', 'Teacher enters an exam mark and a test mark; parent of that child and another parent look', 'Own parent sees both; the other sees neither', async () => {
    let r = await post(t, 'POST', '/api/teacher/exam-marks', { term: 'Mid-Term', subject: 'Mathematics', entries: [{ student_id: kid, obtained_marks: 77, total_marks: 100, written_marks: 55, practical_marks: 22 }] }); K.ok(r.status < 300, 'exam ' + r.status);
    r = await post(t, 'POST', '/api/teacher/tests', { class_name: c5A, subject: 'Urdu', title: 'Seen test', test_date: pkt(), total_marks: 40, test_type: 'Quiz', start_time: '23:30', duration_min: 20, topics: 'Poem pages' }); K.ok(r.status < 300, 'test ' + r.status);
    const id = (await K.row('tests', { title: 'Seen test' }))[0].id;
    r = await post(t, 'PUT', '/api/teacher/test-marks', { testId: id, marks: [{ studentId: kid, obtained: 33 }] }); K.ok(r.status < 300, `test marks ${r.status} ${JSON.stringify(r.json)}`);
    await open(p1, '/parent/report-card'); await p1.p.locator('#content button', { hasText: 'Mid-Term' }).first().click(); await K.w(800); const second = F.s['5A'][1].id; await post(t, 'POST', '/api/teacher/exam-marks', { term: 'Mid-Term', subject: 'Mathematics', entries: [{ student_id: second, obtained_marks: 63.5, total_marks: 100, written_marks: 43.5, practical_marks: 20 }] }); const mineJson = JSON.stringify((await K.api(p1.ctx, 'GET', `/api/parent/children?studentId=${kid}`)).json); K.ok(!mineJson.includes('63.5') && !mineJson.includes(second), 'a classmate’s data is sent'); K.ok((await K.api(p1.ctx, 'GET', `/api/parent/children?studentId=${second}`)).status === 403, 'classmate readable'); const card = await txt(p1.p), tests = await (async () => { await open(p1, '/parent/tests'); await p1.p.locator('#content').getByRole('button', { name: 'Results', exact: true }).click(); await K.w(900); return txt(p1.p); })(); K.ok(/77/.test(card), 'report card: ' + card.slice(0, 300)); K.ok(/33/.test(tests), 'tests: ' + tests.slice(150));
    const other = (await open(p2, '/parent/report-card')) + (await open(p2, '/parent/tests')); K.ok(!other.includes('Poem pages') && !/\b77\b/.test(other), 'other parent sees them');
  });
  await S.t('TC-XRL-02', 'Regression', 'Teacher marks attendance Absent; parent and School Admin look', 'Both show Absent for that child', async () => {
    const r = await post(t, 'POST', '/api/teacher/attendance', { att_date: pkt(), entries: [{ student_id: kid, status: 'Absent' }] }); K.eq(r.status, 201, 'save');
    const mineOf = async () => (await K.api(p1.ctx, 'GET', `/api/parent/children?studentId=${kid}`)).json.attendance.find((x) => x.att_date === pkt())?.status; K.eq(await mineOf(), 'Absent', 'parent record');
    K.ok(/Absent/.test(await open(p1, '/parent/attendance')), 'parent screen');
    await open(admin, '/admin/attendance'); await K.choose(admin.p, admin.p.getByRole('combobox', { name: /lass/ }).first(), c5A).catch(() => {}); await K.w(900); const row = await admin.p.locator('#content tbody tr', { hasText: F.s['5A'][0].name || 'QA 5A Student 01' }).first().innerText(); K.ok(/Absent/.test(row), 'admin row ' + row.replace(/\n/g, ' '));
    await post(t, 'POST', '/api/teacher/attendance', { att_date: pkt(), entries: [{ student_id: kid, status: 'Late' }] }); K.eq(await mineOf(), 'Late', 'parent record after change');
  });
  await S.t('TC-GDE-20', 'Regression', 'How To Use', 'Teacher guides listed; a guide opens; no console error', async () => {
    t.log.console.length = 0; const x = await open(t, '/teacher/guides'); K.ok(x.length > 200, 'empty'); K.ok(!t.log.console.length, t.log.console[0]); return x.slice(0, 80).replace(/\n/g, ' ');
  });
  await S.t('TC-NTF-20', 'Regression', 'Open the bell, click the first item', 'It opens what it is about; no console error', async () => {
    await open(t, '/teacher'); t.log.console.length = 0; await P.locator('header button[aria-label*="otification"]').first().click(); await K.w(800);
    const items = P.locator('.notif-item:visible, .notif:visible, .nt-item:visible, [id*=notif] button:visible, [class*=notif] li:visible'); const n = await items.count(); K.ok(n, 'bell menu: ' + (await P.evaluate(() => [...document.querySelectorAll('[class*=menu],[class*=pop],[class*=drop]')].filter((e) => e.offsetParent).map((e) => e.className + ': ' + e.innerText.slice(0, 120)).join(' || ')))); if (n) await items.first().click(); await K.w(1000); K.ok(!t.log.console.length, t.log.console[0]); return `${n} items`;
  });
  await S.t('TC-SET-20', 'Smoke', 'Change name and phone, save, reload', 'Stored and shown after reload', async () => {
    await open(t2, '/teacher/settings'); await t2.p.fill('#sg-prof-name', 'Tariq Renamed'); await t2.p.fill('#sg-prof-phone', '+92 300 1112223'); await t2.p.getByRole('button', { name: 'Save Changes' }).first().click(); await K.w(2500);
    await open(t2, '/teacher/settings'); K.eq(await t2.p.inputValue('#sg-prof-name'), 'Tariq Renamed', 'name'); K.eq(await t2.p.inputValue('#sg-prof-phone'), '+92 300 1112223', 'phone'); K.ok(await t2.p.locator('#sg-prof-email').evaluate((e) => e.readOnly), 'email editable');
  });
  await S.t('TC-SET-21', 'Security', 'Change password with a wrong current password, a weak one, then a good one', 'First two refused; third signs in with the new password', async () => {
    await open(t2, '/teacher/settings'); const btn = t2.p.locator('button:visible').filter({ hasText: /Change Password|Update Password/ }).last(); const good = 'NewQa#Pass2026x';
    const tryIt = async (cur, next) => { await t2.p.fill('#sg-pw-cur', cur); await t2.p.fill('#sg-pw-new', next); await t2.p.fill('#sg-pw-conf', next); await btn.click(); await K.w(2500); };
    const signsIn = async (pw) => { const { createClient } = require(require('path').join(K.L.WEB, 'node_modules/@supabase/supabase-js')); const c = createClient(K.L.SUPA, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } }); return !(await c.auth.signInWithPassword({ email: K.email('t2'), password: pw })).error; };
    await tryIt('wrong-pass-123', good); K.ok(!(await signsIn(good)), 'wrong current accepted'); await open(t2, '/teacher/settings'); await tryIt(K.L.TP, 'abc'); K.ok(!(await signsIn('abc')), 'weak accepted');
    await open(t2, '/teacher/settings'); await tryIt(K.L.TP, good); K.ok(await signsIn(good), 'new password does not sign in');
  });
  await S.t('TC-PRM-20B', 'Regression', 'School Admin submits and confirms the campus plan; teacher then recommends', 'Teacher is refused and sees the plan is locked', async () => {
    const studs = [...F.s['5A'], ...F.s['5B'], ...F.s['6A']].map((s) => ({ student_id: s.id, action: 'repeat' }));
    const r = await post(admin, 'POST', '/api/promotion', { action: 'submit', items: studs }); K.ok(r.status < 300, `submit ${r.status} ${JSON.stringify(r.json)}`);
    const x = await post(t, 'POST', '/api/promotion', { action: 'recommend', student_id: kid, recommendation: 'promote', note: '' }); K.ok(x.status >= 400, 'accepted after confirm');
    const page = await open(t, '/teacher/promotion'); K.ok(!t.log.console.some((c) => /pageerror/.test(c)), 'page error'); return `${x.status} ${x.json?.error}`;
  });
  await S.done(); process.exit(0);
})().catch((e) => { console.error(e.message.slice(0, 600)); process.exit(1); });
