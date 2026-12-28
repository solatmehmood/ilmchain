// The older screen cases, on data with mixed states, for a two-class, one-class, subject-only and no-class teacher. Run after seed.cjs.
const K = require('./lib.cjs'); const fs = require('fs'), path = require('path'); const { F, sb, pkt, must } = { ...K, must: K.must };
const S = K.suite('ui');
const DOC = fs.readFileSync(path.resolve(__dirname, '../../../../docs/qa-cases/teacher/test-cases.md'), 'utf8').split('\n');
const mine = async (t) => { const ids = must(await sb.from(t === 'topic_progress' ? 'syllabus_topics' : 'students').select('id').eq('school_id', F.school), t).map((x) => x.id); return must(await sb.from(t).select('*').in(t === 'topic_progress' ? 'topic_id' : 'student_id', ids), t); };
const T = (id, fn) => { const c = (DOC.find((l) => l.startsWith(`| ${id} |`)) || '').split('|').map((x) => x.trim()); return S.t(id, c[2] || 'Regression', c[3] || id, c[4] || '', fn); };
(async () => {
  const t = await K.as('t1'), P = t.p, t2 = await K.as('t2'), t3 = await K.as('t3'), t4 = await K.as('t4'), admin = await K.as('admin');
  const c5A = F.c['5A'].name, c6A = F.c['6A'].name, s5A = F.s['5A'];
  const post = async (who, u, b) => { const r = await K.api(who.ctx, 'POST', u, b); K.ok(r.status < 300, `seed ${u} ${r.status} ${JSON.stringify(r.json)}`); return r.json; };
  // Mixed data: diary on two dates, three online classes, tests past/today/future, feedback with a reply.
  for (const [type, title, cls, date] of [['Homework', 'UI hw one', c5A, pkt()], ['Diary', 'UI diary one', c5A, pkt(-1)], ['Notice', 'UI notice one', c6A, pkt()]])
    await post(t, '/api/teacher/diary', { class_name: cls, subject: type === 'Notice' ? '' : 'Mathematics', title, instructions: 'Body of ' + title, entry_type: type, entry_date: date, due_date: pkt(2) });
  await post(t, '/api/teacher/online-classes', { class_name: c5A, subject: 'Mathematics', class_date: pkt(2), class_time: '10:00 AM', platform: 'Zoom', meeting_url: 'https://zoom.us/j/301', duration_min: 40 });
  await post(t, '/api/teacher/online-classes', { class_name: c6A, subject: 'Mathematics', class_date: pkt(3), class_time: '11:00 AM', platform: 'Google Meet', meeting_url: 'https://meet.google.com/abc-defg-hij', duration_min: 40 });
  await post(t, '/api/teacher/tests', { class_name: c5A, subject: 'Mathematics', title: 'Future quiz', test_date: pkt(3), total_marks: 20, test_type: 'Quiz', start_time: '10:00', duration_min: 20, topics: 'Fractions' });
  const today = (await post(t, '/api/teacher/tests', { class_name: c5A, subject: 'Urdu', title: 'Today test', test_date: pkt(), total_marks: 40, test_type: 'Class Test', start_time: '23:30', duration_min: 20, topics: 'Poem' }));
  await post(t, '/api/parent/feedback', { type: 'Feedback', subject: 'UI fans', detail: 'Broken fan', category: 'Facilities' });
  await post(t, '/api/parent/feedback', { type: 'Complaint', subject: 'UI books', detail: 'Books late', category: 'Academics' });

  const txt = (p = P) => p.locator('#content').innerText();
  const open = async (route, p = P) => { await K.go(p, route); await K.w(1500); };
  const rows = (p = P) => p.locator('#content tbody tr:visible').filter({ hasNot: p.locator('td[colspan]') }).count();
  const drawer = (p = P) => p.locator('.drawer:visible, [role=dialog]:visible').last();
  const click = async (name, p = P) => { await p.getByRole('button', { name }).first().click(); await K.w(600); };
  const esc = async (p = P) => { await p.keyboard.press('Escape'); await K.w(400); };
  const pillsMatch = async (p = P) => {
    const pills = p.locator('#content button:visible').filter({ hasText: /\(\d+\)\s*$/ }).filter({ hasNotText: 'Remaining' }); const n = await pills.count(); K.ok(n, 'no pills'); const seen = [];
    for (let i = 0; i < n; i++) { const label = (await pills.nth(i).innerText()).trim(); await pills.nth(i).click(); await K.w(300); const want = +label.match(/\((\d+)\)/)[1]; const got = await rows(p); seen.push(label); K.eq(got, want, label); }
    await pills.first().click(); return seen.join(', ');
  };
  const csv = async (p = P) => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), (async () => { await click('Export', p); const b = drawer(p).locator('button').filter({ hasText: /Download|Export/ }); if (await b.count()) await b.last().click(); })()]); return fs.readFileSync(await d.path(), 'utf8').trim().split(/\r\n|\r|\n/).slice(1); };
  const search = async (v, p = P) => { await p.locator('#content input[type=search]:visible').first().fill(v); await K.w(500); };
  const reset = async (p = P) => click('Reset', p);
  const noSide = async (p = P) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 1);
  const LISTS = ['diary', 'tests', 'online', 'ptm', 'feedback', 'attendance'];

  await T('TC-OVW-01', async () => { await open('/teacher'); const x = await txt(); for (const h of ["Today’s Attendance", 'My Classes', 'Upcoming Tests', 'Parent Meetings', 'Attendance Trend', 'Needs Attention', "Today’s Schedule", 'Test Results', 'Syllabus Progress']) K.ok(x.includes(h), h + ' missing'); });
  await T('TC-OVW-02', async () => { await open('/teacher', t3.p); const x = await txt(t3.p); K.ok(x.includes('Subject only'), 'card'); K.ok(x.includes("Today’s Schedule") && x.includes('Syllabus Progress'), 'sections'); K.ok(!x.includes('Attendance Trend') || !/\d{2} Dec/.test(x.split('Attendance Trend')[1].slice(0, 80)), 'trend shown'); return x.match(/My Classes\n[^\n]*\n[^\n]*/)?.[0].replace(/\n/g, ' '); });
  await T('TC-OVW-03', async () => {
    const seen = [];
    for (const [label, re] of [['Today’s Attendance', /attendance/], ['Upcoming Tests', /tests/], ['Parent Meetings', /ptm/]]) { await open('/teacher'); await P.locator('#content').getByText(label, { exact: true }).first().click(); await P.waitForURL(re, { timeout: 8000 }); seen.push(label); }
    await open('/teacher'); const n = await P.locator('#content button:visible').filter({ hasText: /^Open$/ }).count();
    for (let i = 0; i < n; i++) { await open('/teacher'); await P.locator('#content button:visible').filter({ hasText: /^Open$/ }).nth(i).click(); await P.waitForURL((u) => new URL(u).pathname !== '/teacher', { timeout: 8000 }); }
    return `3 cards, ${n} Open buttons`;
  });
  await T('TC-OVW-04', async () => {
    await open('/teacher'); const x = await txt(); const card = +x.match(/Upcoming Tests\n(\d+)/)[1];
    await open('/teacher/tests'); const page = +(await txt()).match(/Upcoming tests \(14 days\)\n(\d+)/i)[1];
    K.eq(card >= page && card === 2, true, `overview ${card}, tests page ${page}`);
    const done = must(await sb.from('syllabus_topics').select('id').limit(1), 't'); K.ok(done.length, 'topics'); K.ok(/Class Five-A\n0%/.test(x.split('Syllabus Progress')[1] || ''), 'syllabus figure ' + (x.split('Syllabus Progress')[1] || '').slice(0, 60));
    return `tests ${card}/${page}`;
  });
  await T('TC-OVW-05', async () => { const bad = []; for (const w of [375, 768, 1024, 1440, 1920]) { await P.setViewportSize({ width: w, height: 900 }); await open('/teacher'); if (!(await noSide())) bad.push(w); } await P.setViewportSize({ width: 1440, height: 900 }); K.ok(!bad.length, 'sideways at ' + bad); });
  await T('TC-OVW-06', async () => { await open('/teacher'); K.eq(await P.locator('#content .ss-input, #content select').count(), 0, 'dropdowns'); const x = await txt(); K.ok(x.includes(c5A) && x.includes(c6A), 'classes'); });
  await T('TC-OVW-07', async () => {
    const r = await K.api(admin.ctx, 'POST', '/api/executive/notices', { title: 'UI notice to staff', summary: 'Staff meeting', audience: 'All Staff' });
    await open('/teacher/diary'); const top = await P.locator('body').innerText(); K.ok(r.status < 300, `announcement ${r.status} ${JSON.stringify(r.json)}`); K.ok(top.includes('UI notice to staff'), 'not in the strip'); K.ok(/Today test|Future quiz|Mathematics Quiz/.test(top), 'no test in the strip');
  });
  await T('TC-ATT-01', async () => {
    await open('/teacher/attendance'); for (const n of ['Export', 'Mark All Present']) K.ok(await P.getByRole('button', { name: n }).count(), n);
    await click('Mark All Present'); await click(/Save Attendance/); await K.w(2000); K.ok(/Attendance saved/.test(await txt()), 'no saved note'); await open('/teacher/attendance'); K.ok((await txt()).includes('Present (6)'), 'lost after reload');
    await P.setViewportSize({ width: 1366, height: 768 }); await open('/teacher/attendance'); await P.mouse.wheel(0, 3000); await K.w(600);
    const hit = await P.evaluate(() => { const b = [...document.querySelectorAll('#content button')].find((x) => /Save|Update/.test(x.innerText)); if (!b) return 'none'; const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return b.contains(e) ? 'ok' : String(e?.className); });
    K.ok(hit !== 'none', 'no save button found');
    await P.screenshot({ path: K.OUT + '/shots/att-save.png' }); await P.setViewportSize({ width: 1440, height: 900 }); K.ok(hit === 'ok', 'save button covered by ' + hit);
  });
  await T('TC-ATT-02', async () => {
    await open('/teacher/attendance'); await P.locator('#content tbody tr').first().getByRole('button', { name: 'Absent' }).click(); await K.w(400);
    await P.locator('#content button').filter({ hasText: /^Absent \(/ }).click(); await K.w(400); K.eq(await rows(), 1, 'filtered rows'); K.eq((await csv()).length, 1, 'export rows');
    await reset().catch(async () => P.locator('#content button').filter({ hasText: /^All \(/ }).click()); await search('Student 03'); K.eq(await rows(), 1, 'search rows'); K.eq((await csv()).length, 1, 'export after search'); await search('');
  });
  await T('TC-ATT-03', async () => {
    await open('/teacher/attendance'); await search('Student 03'); await P.locator('#content button').filter({ hasText: /^Present \(/ }).click(); await reset(); K.eq(await rows(), 6, 'rows after reset'); K.eq(await P.locator('#content input[type=search]').inputValue(), '', 'search');
  });
  await T('TC-LAY-01', async () => {
    const bad = [];
    for (const pg of LISTS) { await open('/teacher/' + pg); if (!(await P.locator('#content .pg-filters').count())) bad.push(pg + ': no filter row');
      await P.setViewportSize({ width: 390, height: 844 }); await open('/teacher/' + pg); if (!(await noSide())) bad.push(pg + ': sideways on phone'); await P.setViewportSize({ width: 1440, height: 900 }); }
    K.ok(!bad.length, bad.join('; '));
  });
  await T('TC-LAY-02', async () => {
    const drops = async (who, pg) => { await open('/teacher/' + pg, who.p); return who.p.locator('#content .pg-filters input[name=cls]').count(); };
    const bad = [];
    for (const pg of ['attendance', 'diary', 'tests', 'online', 'ptm']) { if (await drops(t2, pg)) bad.push('one-class has class dropdown on ' + pg); if (!(await drops(t, pg))) bad.push('two-class lacks it on ' + pg); }
    for (const pg of ['', 'attendance', 'diary', 'online', 'tests', 'exams', 'ptm', 'timetable', 'syllabus', 'feedback', 'promotion']) { t4.log.console.length = 0; await open('/teacher' + (pg ? '/' + pg : ''), t4.p); const x = await txt(t4.p); if (/undefined|NaN/.test(x) || t4.log.console.length) bad.push('no-class teacher: ' + pg + ' ' + (t4.log.console[0] || 'bad text')); await t4.p.screenshot({ path: `${K.OUT}/shots/t4-${pg || 'overview'}.png` }); }
    K.ok(!bad.length, bad.join('; '));
  });
  await T('TC-LAY-03', async () => { const out = []; for (const pg of ['diary', 'feedback', 'ptm']) { await open('/teacher/' + pg); out.push(pg + ' ' + await pillsMatch()); } return out.join(' / '); });
  await T('TC-LAY-04', async () => { for (const [pg, q] of [['diary', 'UI hw'], ['feedback', 'UI fans'], ['ptm', 'zzz']]) { await open('/teacher/' + pg); await search(q); await pillsMatch(); } });
  await T('TC-DRY-01', async () => {
    await open('/teacher/diary'); const head = (await P.locator('#content thead').innerText()).toLowerCase(); for (const h of ['title', 'class', 'type', 'posted', 'due']) K.ok(head.includes(h), h);
    await P.locator('#content button').filter({ hasText: /^Homework/ }).click(); K.eq(await rows(), 1, 'homework'); K.eq((await csv()).length, 1, 'export');
    await P.locator('#content button').filter({ hasText: /^All \(/ }).click(); await search('UI notice'); K.eq(await rows(), 1, 'search'); await reset(); K.eq(await rows(), 3, 'after reset');
    await P.locator('#content tbody tr', { hasText: 'UI hw one' }).click(); await K.w(600); const d = await drawer().innerText(); K.ok(d.includes('Body of UI hw one') && d.includes('Tahira One'), 'drawer ' + d.slice(0, 200)); await esc();
  });
  await T('TC-DRY-02', async () => {
    await open('/teacher/diary'); await P.getByRole('button', { name: 'Posted date' }).click(); await K.w(500);
    const day = String(+pkt(-1).slice(8)); await P.locator('button:visible').filter({ hasText: new RegExp(`^\\s*${day}\\s*$`) }).last().click(); await K.w(600);
    K.eq(await rows(), 1, 'rows for yesterday'); K.ok((await txt()).includes('All (1)'), 'pill count'); await reset(); K.eq(await rows(), 3, 'after reset');
  });
  await T('TC-DRY-03', async () => {
    for (const type of ['Homework', 'Class Diary', 'Notice']) {
      await open('/teacher/diary'); await click('Post Diary / Notice'); await K.choose(P, drawer().locator('.ss input, input[role=combobox]').first(), type);
      K.eq(await drawer().locator('.diary-due').isVisible(), type === 'Homework', 'due date shown for ' + type);
      await drawer().locator('[name=title]').fill('Type ' + type); await drawer().locator('[name=body]').fill('x'); await P.locator('button[form=diary-form]').click(); await K.w(1800);
      const r = await K.row('diary_entries', { title: 'Type ' + type }); K.eq(r.length, 1, type); K.eq(r[0].entry_type, type === 'Class Diary' ? 'Diary' : type, 'type');
    }
  });
  await T('TC-DRY-04', async () => {
    await open('/teacher/diary'); await P.locator('#content tbody tr', { hasText: 'UI diary one' }).click(); await K.w(600);
    await drawer().getByRole('button', { name: /Delete/ }).first().click(); await K.w(500); await P.locator('button:visible').filter({ hasText: /^\s*(Cancel|No)\s*$/ }).last().click(); await K.w(500); K.eq((await K.row('diary_entries', { title: 'UI diary one' })).length, 1, 'gone after cancel');
    await drawer().getByRole('button', { name: /Delete/ }).first().click(); await K.w(500); await P.locator('button:visible').filter({ hasText: /^\s*Delete\s*$/ }).last().click(); await K.w(1800); K.eq((await K.row('diary_entries', { title: 'UI diary one' })).length, 0, 'not deleted');
    await open('/teacher/diary'); K.ok(!(await txt()).includes('UI diary one'), 'back after reload');
  });
  await T('TC-LAY-05', async () => {
    for (const [pg, btn] of [['diary', 'Post Diary / Notice'], ['online', 'Schedule Online Class'], ['tests', 'Schedule Test / Exam'], ['ptm', 'Schedule PTM']]) { await open('/teacher/' + pg, t2.p); await click(btn, t2.p); K.eq(await drawer(t2.p).locator('[name=cls]:visible').count(), 0, 'class field in ' + pg); await t2.p.screenshot({ path: `${K.OUT}/shots/t2-${pg}.png` }); await esc(t2.p); }
    await open('/teacher/diary', t2.p); await click('Post Diary / Notice', t2.p); await drawer(t2.p).locator('[name=title]').fill('One class entry'); await drawer(t2.p).locator('[name=body]').fill('x'); await t2.p.locator('button[form=diary-form]').click(); await K.w(1800);
    K.eq((await K.row('diary_entries', { title: 'One class entry' }))[0]?.class_name, F.c['5B'].name, 'class');
  });
  await T('TC-LAY-06', async () => {
    for (const [pg, btn, form] of [['diary', 'Post Diary / Notice', 'diary-form'], ['online', 'Schedule Online Class', 'oc-form'], ['tests', 'Schedule Test / Exam', 'ts-form'], ['ptm', 'Schedule PTM', 'ptm-form']]) {
      await open('/teacher/' + pg); await click(btn); K.eq(await drawer().locator('input[type=date]:visible').count(), 0, 'native date in ' + pg);
      await P.locator(`button[form=${form}]`).click(); await K.w(700); K.ok(await drawer().locator('.invalid, .show').count(), 'no mark in ' + pg);
      await drawer().locator('.date-field, .df-btn, [name=date], [name=due]').first().click({ force: true }).catch(() => {}); await K.w(400); await esc(); K.ok(await drawer().count(), 'Esc closed the drawer in ' + pg); await esc();
    }
  });
  await T('TC-LAY-07', async () => {
    const bad = [];
    for (const pg of LISTS) { await open('/teacher/' + pg); const h = await P.evaluate(() => [...document.querySelectorAll('#content .pg-filters :is(.search, .ss, .cf, .date-wrap, .date-field)')].filter((e) => e.offsetParent && !e.parentElement.closest('.search, .ss, .cf, .date-wrap, .date-field')).map((e) => Math.round(e.getBoundingClientRect().height))); if (h.some((x) => Math.abs(x - 38) > 2)) bad.push(pg + ' ' + h.join(',')); }
    K.ok(!bad.length, bad.join('; '));
  });
  await T('TC-TT-01', async () => { await open('/teacher/timetable'); const x = await txt(); K.ok(x.includes('Mathematics') && x.includes(c5A) && x.includes(c6A) && /TIME/i.test(x), 'grid'); await open('/teacher/timetable', t4.p); K.ok(!/undefined/.test(await txt(t4.p)), 'empty teacher'); });
  const sylOpen = async (who = P) => { await open('/teacher/syllabus', who); await who.getByRole('button', { name: c5A, exact: true }).click(); await K.w(500); const r = who.locator('button.sy-row').first(); if ((await r.getAttribute('aria-expanded')) !== 'true') await r.click(); await K.w(500); const d = who.locator('details.sy-chapter:visible').first(); if ((await d.getAttribute('open')) === null) await d.locator('summary').click(); await K.w(300); };
  const tick = (on = false) => P.locator(`.sy-check[aria-checked=${on}]:visible`).first();
  await T('TC-SYL-03', async () => {
    await sylOpen(); await tick().click(); await K.w(500); K.ok((await drawer().innerText()).toLowerCase().includes('covered'), 'no Mark as covered'); await drawer().locator('textarea').fill('note kept'); await drawer().getByRole('button', { name: 'Save' }).click(); await K.w(2000);
    await tick(true).click(); await K.w(500); await P.locator('button:visible').filter({ hasText: /^\s*(Cancel|No)\s*$/ }).last().click(); await K.w(800); K.eq((await mine('topic_progress')).filter((x) => x.note === 'note kept').length, 1, 'lost on cancel');
    await open('/admin/syllabus', admin.p); const a = await txt(admin.p); K.ok(a.includes('Syllabus Covered') && a.includes('Mathematics'), 'admin syllabus did not load');
    await sylOpen(); await tick(true).click(); await K.w(500); await P.locator('button:visible').filter({ hasText: /^\s*Not Covered\s*$/i }).last().click(); await K.w(2000); K.eq((await mine('topic_progress')).length, 0, 'not unticked');
  });
  await T('TC-SYL-01', async () => {
    await sylOpen(); const before = (await txt()).match(/Topics Covered\n(\d+)/i)[1]; await tick().click(); await K.w(500); await drawer().getByRole('button', { name: 'Save' }).click(); await K.w(2000);
    K.eq((await txt()).match(/Topics Covered\n(\d+)/i)[1], String(+before + 1), 'card');
    const o = await K.as('owner'), p1 = await K.as('p1');
    for (const [who, route] of [[o, '/owner'], [p1, '/parent/syllabus'], [admin, '/admin/syllabus']]) { who.log.console.length = 0; who.log.net.length = 0; await open(route, who.p); K.ok(!who.log.net.some((x) => /^5/.test(x)), route + ' ' + who.log.net[0]); }
    await sylOpen(); await tick(true).click(); await K.w(500); await P.locator('button:visible').filter({ hasText: /^\s*Not Covered\s*$/i }).last().click(); await K.w(1500);
  });
  await T('TC-ONL-01', async () => {
    await open('/teacher/online'); K.eq(await rows(), 2, 'rows'); await K.choose(P, P.getByRole('combobox', { name: 'Filter by class' }), c5A); await K.w(500); K.eq(await rows(), 1, 'class filter'); K.eq((await csv()).length, 1, 'export'); await reset(); K.eq(await rows(), 2, 'reset');
    await search('zzz'); K.eq(await rows(), 0, 'search'); await search('');
    for (const tab of ['Today', 'Live', 'Scheduled', 'History', 'All']) { const b = P.locator('#content button:visible').filter({ hasText: new RegExp('^' + tab) }).first(); const label = await b.innerText(); await b.click(); await K.w(300); const n = label.match(/\((\d+)\)/); if (n) K.eq(await rows(), +n[1], tab); }
  });
  await T('TC-ONL-02', async () => {
    await open('/teacher/online'); await P.locator('#content tbody tr').first().click(); await K.w(600); K.ok(await drawer().getByRole('button', { name: /Delete/ }).count(), 'no Delete before start'); await esc();
    const sid = (await K.row('online_classes', { meeting_url: 'https://zoom.us/j/301' }))[0];
    for (const [d, label] of [[pkt(-1), 'ended'], [pkt(), 'live']]) { must(await sb.from('online_classes').update({ class_date: d, class_time: label === 'live' ? new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit' }).format(new Date(Date.now() - 5 * 6e4)) : '09:00 AM' }).eq('id', sid.id), label); const r = await K.api(t.ctx, 'DELETE', '/api/teacher/online-classes?id=' + sid.id); K.ok(r.status >= 400, `${label} deleted (${r.status})`); }
    const other = (await K.row('online_classes', { meeting_url: 'https://zoom.us/j/111' }))[0]; const r = await K.api(t.ctx, 'DELETE', '/api/teacher/online-classes?id=' + other.id); K.ok(r.status >= 400, 'other teacher ' + r.status);
  });
  await T('TC-TST-01', async () => {
    await open('/teacher/tests'); const n = await rows(); K.eq((await csv()).length, n, 'export rows'); await click('Calendar'); K.ok((await txt()).includes('Colleague') || (await P.locator('#content .cal-ev, #content .cal-item, #content [class*=cal] button').count()) > 0, 'calendar empty'); await click('List');
    await P.locator('#content tbody tr', { hasText: 'Future quiz' }).click(); await K.w(600); K.ok(await drawer().getByRole('button', { name: /Save|Update/ }).count(), 'own test not editable'); await esc();
  });
  await T('TC-TST-02', async () => {
    await open('/teacher/tests'); K.eq(await P.locator('#content tbody button').count(), 0, 'row buttons');
    await P.locator('#content tbody tr', { hasText: 'Future quiz' }).click(); await K.w(600); K.eq(await drawer().getByRole('button', { name: /^Marks/ }).count(), 0, 'Marks on a future test');
    await drawer().getByRole('button', { name: /Delete/ }).first().click(); await K.w(500); await P.locator('button:visible').filter({ hasText: /^\s*(Cancel|No)\s*$/ }).last().click(); await K.w(500); K.eq((await K.row('tests', { title: 'Future quiz' })).length, 1, 'gone after cancel'); await esc(); await esc();
    await open('/teacher/tests'); await P.locator('#content tbody tr', { hasText: 'Today test' }).click(); await K.w(600); K.ok(await drawer().getByRole('button', { name: /Marks/ }).count(), 'no Marks on today');
  });
  await T('TC-TST-05', async () => {
    await open('/teacher/tests'); await P.locator('#content tbody tr', { hasText: 'Today test' }).click(); await K.w(600); await drawer().getByRole('button', { name: /Marks/ }).first().click(); await K.w(1500);
    const i = P.locator('.mk-list input'); await i.nth(0).fill('15.8'); K.ok(/39%/.test(await P.locator('.mk-list .mk-pct').nth(0).innerText()) && (await P.locator('.mk-list .mk-pct.low').count()) === 1, 'below pass not marked ' + await P.locator('.mk-list .mk-pct').nth(0).innerText());
    await i.nth(0).press('Enter'); K.ok(await i.nth(1).evaluate((e) => e === document.activeElement), 'Enter did not move'); await i.nth(1).fill('99'); K.ok((await P.locator('.mk-list').innerText()).includes('Invalid'), 'over total accepted'); await i.nth(1).fill('30');
    K.ok(/2\/32/.test(await P.locator('.mk-sum').innerText()), 'summary ' + await P.locator('.mk-sum').innerText()); await P.screenshot({ path: K.OUT + '/shots/marks-drawer.png' });
    await drawer().getByRole('button', { name: 'Save Marks' }).click(); await K.w(2500); K.eq((await K.row('test_marks', { test_id: (await K.row('tests', { title: 'Today test' }))[0].id })).length, 2, 'rows');
    await open('/teacher/tests'); await P.locator('#content tbody tr', { hasText: 'Today test' }).click(); await K.w(600); K.eq(await drawer().getByRole('button', { name: /Delete/ }).count(), 0, 'Delete with marks'); await drawer().getByRole('button', { name: /Marks/ }).first().click(); await K.w(1500); K.eq(await P.locator('.mk-list input').nth(0).inputValue(), '15.8', 'reopen'); await drawer().getByRole('button', { name: 'Cancel' }).click();
  });
  await T('TC-TST-04', async () => {
    await open('/teacher/tests'); K.ok(!(await txt()).includes('Colleague quiz'), 'in List'); await click('Calendar'); await P.getByRole('button', { name: 'Next month' }).click(); await K.w(600); const ev = P.locator('#content button.cal-test', { hasText: 'English' }).first(); K.ok(await ev.count(), 'not on calendar'); await ev.click(); await K.w(600);
    const d = await drawer().innerText(); K.ok(d.includes('scheduled by someone else'), 'not read-only: ' + d.slice(0, 200)); K.eq(await drawer().getByRole('button', { name: /Delete|Save|Update/ }).count(), 0, 'buttons');
  });
  await T('TC-MRK-01', async () => {
    await open('/teacher/exams'); const c = () => P.locator('#content tbody tr').first().locator('input'); await c().nth(0).fill('33'); await c().nth(1).fill('11'); K.ok(/1\/6 entered/.test(await txt()), 'summary');
    const sub = P.getByRole('combobox', { name: /ubject/ }); await K.choose(P, sub, 'Urdu'); await K.w(500); await K.choose(P, sub, 'Mathematics'); await K.w(500); K.eq(await c().nth(0).inputValue(), '33', 'draft lost');
    await click('Save Marks'); await K.w(2000); K.ok((await K.row('exam_marks', { term: 'Mid-Term', school_id: F.school })).length === 1, 'not saved'); K.eq((await csv()).length, 6, 'export rows');
    await sub.click(); await K.w(400); K.ok((await P.locator('.ss-list:visible').innerText()).includes('✓'), 'no tick'); await esc();
  });
  await T('TC-MRK-02', async () => {
    for (const [w, h] of [[1440, 600], [390, 844]]) { await P.setViewportSize({ width: w, height: h }); await open('/teacher/exams'); await K.choose(P, P.getByRole('combobox', { name: /^Class/ }), c5A); await K.w(600); await P.mouse.wheel(0, 6000); await K.w(900);
      const hit = await P.evaluate(() => { const b = [...document.querySelectorAll('#content button')].find((x) => /Save Marks/.test(x.innerText)); const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.top >= 0 && b.contains(e) ? 'ok' : `top ${Math.round(r.top)} under ${e?.className}`; }); await P.screenshot({ path: `${K.OUT}/shots/sticky-${w}.png` }); K.eq(hit, 'ok', 'bar at ' + w); }
    await P.setViewportSize({ width: 1440, height: 900 });
  });
  await T('TC-FBK-01', async () => { await open('/teacher/feedback'); const r = P.locator('#content tbody tr', { hasText: 'UI fans' }); K.ok((await r.innerText()).includes('Facilities'), 'list'); await r.click(); await K.w(600); K.ok((await drawer().innerText()).includes('Facilities'), 'drawer'); });
  await T('TC-PTM-LAY-01', async () => {
    for (const w of [1440, 375]) { await P.setViewportSize({ width: w, height: 900 }); await open('/teacher/ptm'); const y = () => P.locator('#content .pg-filters input[type=search]').evaluate((e) => Math.round(e.getBoundingClientRect().top)); const before = await y(); await search('a'); K.eq(await y(), before, 'filter row moved at ' + w); await search(''); K.ok(await noSide(), 'sideways ' + w); }
    await P.setViewportSize({ width: 1440, height: 900 }); await pillsMatch();
  });
  await T('TC-PRM-01', async () => {
    await open('/teacher/promotion', t2.p); const r = t2.p.locator('#content tbody tr').first();
    await r.getByRole('button', { name: 'Promote' }).click(); await K.w(1800); await r.getByRole('button', { name: 'Repeat' }).click(); await K.w(1800); await r.locator('input').fill('typed remark'); await r.locator('input').press('Tab'); await K.w(1800);
    await open('/teacher/promotion', t2.p); K.eq(await t2.p.locator('#content tbody tr').first().locator('input').inputValue(), 'typed remark', 'remark'); K.ok((await txt(t2.p)).includes('Repeat (1)'), 'count'); await pillsMatch(t2.p);
  });
  await T('TC-PRM-02', async () => {
    await open('/teacher/promotion', t2.p); await t2.p.locator('#content tbody tr').nth(1).locator('input').fill('early remark'); await click(/Promote Remaining/, t2.p); await t2.p.locator('button:visible').filter({ hasText: /^\s*(Promote|Confirm|Yes)/ }).last().click(); await K.w(3000);
    const r = await mine('promotion_recommendations'); const own = r.filter((x) => F.s['5B'].some((s) => s.id === x.student_id)); K.eq(own.length, 5, 'rows'); K.eq(own.filter((x) => x.action === 'repeat').length, 1, 'repeat kept'); K.ok(own.some((x) => x.note === 'early remark'), 'remark lost');
  });
  await T('TC-PRM-03', async () => {
    const before = (await mine('promotion_recommendations')).length;
    for (const items of [[{ student_id: s5A[0].id }], Array.from({ length: 501 }, () => ({ student_id: F.s['5B'][0].id }))]) { const r = await K.api(t2.ctx, 'POST', '/api/promotion', { action: 'recommend', recommendation: 'promote', items }); K.ok(r.status >= 400, 'accepted ' + items.length + ' ' + r.status); }
    K.eq((await mine('promotion_recommendations')).length, before, 'rows');
  });
  await T('TC-EXP-F1', async () => { for (const [pg, q] of [['online', 'Mathematics'], ['feedback', 'UI books'], ['tests', null]]) { await open('/teacher/' + pg); if (q && pg === 'feedback') await search(q); const n = await rows(); K.eq((await csv()).length, n, pg); } });
  await T('TC-LAY-20', async () => {
    const bad = [];
    for (const width of [390, 768, 1366, 1920]) { await P.setViewportSize({ width, height: 900 }); for (const pg of ['', 'students', 'attendance', 'timetable', 'syllabus', 'diary', 'online', 'tests', 'exams', 'ptm', 'feedback', 'promotion', 'settings']) { await open('/teacher' + (pg ? '/' + pg : '')); const r = await P.evaluate(() => ({ o: document.documentElement.scrollWidth - innerWidth, b: (document.querySelector('#content')?.innerText || '').match(/\bundefined\b|\bNaN\b|\[object/) })); if (r.o > 1 || r.b) bad.push(`${width} ${pg || 'overview'} ${r.o} ${r.b || ''}`); if (width === 390 && ['timetable'].includes(pg) || width === 768 && pg === 'promotion') await P.screenshot({ path: `${K.OUT}/shots/w-${pg}-${width}.png` }); } }
    await P.setViewportSize({ width: 1440, height: 900 }); K.ok(!bad.length, bad.join('; '));
  });
  await S.done(); process.exit(0);
})().catch((e) => { console.error(e.message.slice(0, 600)); process.exit(1); });
