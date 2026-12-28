// Teacher journeys through the screens: create, see on the database and parent side, delete. Run after seed.cjs.
const K = require('./lib.cjs'); const { F, pkt } = K;
const S = K.suite('flows');
(async () => {
  const t = await K.as('t1'), p1 = await K.as('p1'), p2 = await K.as('p2'), p6 = await K.as('p6');
  const P = t.p, c5A = F.c['5A'].name, c6A = F.c['6A'].name;
  const open = async (btn) => { await P.getByRole('button', { name: btn }).first().click(); await K.w(600); };
  const drawer = () => P.locator('.drawer:visible, [role=dialog]:visible').last();
  const fill = (name, v) => drawer().locator(`[name="${name}"]`).fill(v);
  const submit = async (form) => { await P.locator(`button[form="${form}"]`).click(); await K.w(1800); };
  const toasts = () => P.evaluate(() => [...document.querySelectorAll('.toast')].map((x) => x.innerText.replace(/\n/g, ' ')).join(' | '));
  const text = () => P.locator('#content').innerText();
  const parentSees = async (s, route, needle) => { await K.go(s.p, route); await K.w(2000); return (await s.p.locator('#content').innerText()).includes(needle); };
  const mine = async (table, match) => K.row(table, match);
  const confirmDelete = async () => { await drawer().getByRole('button', { name: /Delete/ }).first().click(); await K.w(500); await P.locator('button:visible').filter({ hasText: /^\s*Delete\s*$/ }).last().click(); await K.w(1800); };

  await S.t('TC-DRY-20', 'Smoke', 'Post homework from the drawer, reload, open as parent, delete', 'Stored once; own parent sees it, other class does not; delete removes it for both', async () => {
    await K.go(P, '/teacher/diary'); await open('Post Diary / Notice');
    await fill('title', 'UI homework'); await fill('body', 'Read page 9'); await submit('diary-form');
    K.eq((await mine('diary_entries', { title: 'UI homework' })).length, 1, 'rows');
    await K.go(P, '/teacher/diary'); K.ok((await text()).includes('UI homework'), 'not listed after reload');
    K.ok(await parentSees(p6, '/parent/diary', 'UI homework'), 'own parent does not see it');
    K.ok(!(await parentSees(p2, '/parent/diary', 'UI homework')), 'other class parent sees it');
    await P.locator('tr', { hasText: 'UI homework' }).click(); await K.w(600); await confirmDelete();
    K.eq((await mine('diary_entries', { title: 'UI homework' })).length, 0, 'rows after delete');
    K.ok(!(await parentSees(p6, '/parent/diary', 'UI homework')), 'parent still sees it');
  });
  await S.t('TC-DRY-21', 'Regression', 'Post the diary form with no title and details', 'Refused with a message; nothing stored', async () => {
    const n = (await mine('diary_entries', { school_id: F.school })).length;
    await K.go(P, '/teacher/diary'); await open('Post Diary / Notice'); await submit('diary-form');
    K.ok(await drawer().locator('.invalid, .show').count(), 'no field error shown');
    K.eq((await mine('diary_entries', { school_id: F.school })).length, n, 'rows'); await P.keyboard.press('Escape');
  });
  await S.t('TC-ONL-20', 'Smoke', 'Schedule an online class from the drawer, open as parent, delete', 'Stored once; only own parent sees it; delete removes it', async () => {
    await K.go(P, '/teacher/online'); await open('Schedule Online Class');
    await fill('link', 'https://zoom.us/j/909090'); await submit('oc-form');
    const r = await mine('online_classes', { meeting_url: 'https://zoom.us/j/909090' }); K.eq(r.length, 1, 'rows');
    const join = async (who) => { await K.go(who.p, '/parent/online'); await K.w(2500); return who.p.locator('#content').innerText(); };
    K.ok(/English|Mathematics/.test(await join(p6)) && !/No online classes/.test(await join(p6)), 'own parent does not see it');
    K.ok(/No online classes/.test(await join(p2)) || !(await join(p2)).includes('Tahira One'), 'other class parent sees it');
    await K.go(P, '/teacher/online'); await P.locator('tr', { hasText: r[0].class_name }).filter({ hasText: r[0].class_time.replace(/^0/, '').toLowerCase().replace(/ .*/, '') }).first().click(); await K.w(700);
    await confirmDelete(); K.eq((await mine('online_classes', { meeting_url: 'https://zoom.us/j/909090' })).length, 0, 'rows after delete');
    K.ok(/No online classes/.test(await join(p6)), 'parent still sees it');
  });
  await S.t('TC-TST-20', 'Smoke', 'Schedule a test from the drawer, open as parent, delete it', 'Stored once; only own parent sees it; delete removes it', async () => {
    await K.go(P, '/teacher/tests'); await open('Schedule Test / Exam');
    await fill('marks', '25'); await fill('title', 'UI test'); await fill('topics', 'Chapter 2'); await submit('ts-form');
    K.eq((await mine('tests', { title: 'UI test' })).length, 1, 'rows ' + await toasts());
    K.ok(await parentSees(p6, '/parent/tests', 'Chapter 2'), 'own parent does not see it');
    K.ok(!(await parentSees(p2, '/parent/tests', 'Chapter 2')), 'other class parent sees it');
    await K.go(P, '/teacher/tests'); await P.locator('tr', { hasText: 'UI test' }).click(); await K.w(700);
    await drawer().getByRole('button', { name: /Delete/ }).first().click(); await K.w(600);
    const yes = P.locator('button:visible').filter({ hasText: /^\s*Delete\s*$/ }).last(); if (await yes.count()) await yes.click(); await K.w(1800);
    K.eq((await mine('tests', { title: 'UI test' })).length, 0, 'rows after delete');
  });
  await S.t('TC-ATT-20', 'Smoke', 'Mark All Present for 6A, save, reload, open parent', 'One Present row per student; shown after reload; parent sees today', async () => {
    await K.go(P, '/teacher/attendance'); await P.getByRole('button', { name: 'Mark All Present' }).click(); await K.w(500);
    await P.getByRole('button', { name: /Save Attendance/ }).click(); await K.w(2500);
    const r = await mine('attendance', { att_date: pkt(), school_id: F.school }); K.eq(r.filter((x) => x.status === 'Present').length, F.s['6A'].length, 'rows ' + await toasts());
    await K.go(p6.p, '/parent'); await K.w(2000); K.ok(/Present/.test(await p6.p.locator('#content').innerText()), 'parent does not see today');
    await K.go(P, '/teacher/attendance'); K.ok((await text()).includes(`Present (${F.s['6A'].length})`), 'count after reload');
  });
  await S.t('TC-MRK-20', 'Smoke', 'Enter a mark on Exam Marks, save, reload; empty it, save, reload', 'Stored and shown; emptied mark is removed, not kept', async () => {
    const rows = () => mine('exam_marks', { school_id: F.school, term: 'Mid-Term' });
    await K.go(P, '/teacher/exams'); const cells = P.locator('#content tbody tr').first().locator('input');
    await cells.nth(0).fill('55'); await cells.nth(1).fill('20'); await P.getByRole('button', { name: 'Save Marks' }).click(); await K.w(2500);
    let r = await rows(); K.eq(r.length, 1, 'rows'); K.eq(Number(r[0].obtained_marks), 75, 'total');
    await K.go(P, '/teacher/exams'); K.eq(await P.locator('#content tbody tr').first().locator('input').nth(0).inputValue(), '55', 'after reload');
    const c = P.locator('#content tbody tr').first().locator('input'); await c.nth(0).fill(''); await c.nth(1).fill('');
    await P.getByRole('button', { name: 'Save Marks' }).click(); await K.w(2500);
    K.eq((await rows()).length, 0, 'rows after clearing ' + await toasts());
    await K.go(P, '/teacher/exams'); K.eq(await P.locator('#content tbody tr').first().locator('input').nth(0).inputValue(), '', 'after reload');
  });
  await S.t('TC-MRK-21', 'Regression', 'Type a written mark above 70', 'Refused; nothing stored', async () => {
    await K.go(P, '/teacher/exams'); const c = P.locator('#content tbody tr').first().locator('input');
    await c.nth(0).fill('99'); await c.nth(1).fill('10'); await P.getByRole('button', { name: 'Save Marks' }).click(); await K.w(1800);
    const r = await mine('exam_marks', { school_id: F.school, term: 'Mid-Term' });
    K.ok(!r.some((x) => Number(x.written_marks) > 70), 'stored ' + JSON.stringify(r.map((x) => x.written_marks)));
  });
  await S.t('TC-PTM-20', 'Smoke', 'Schedule a parent meeting with one student', 'Listed after reload; that parent sees it, another does not', async () => {
    await K.go(P, '/teacher/ptm'); await open('Schedule PTM');
    await drawer().locator('input[name=kid]').first().check({ force: true }); await fill('agenda', 'UI meeting'); await submit('ptm-form');
    await K.go(P, '/teacher/ptm'); K.ok((await text()).includes('UI meeting'), 'not listed ' + await toasts());
    K.ok(await parentSees(p6, '/parent/ptm', 'UI meeting'), 'invited parent does not see it');
    K.ok(!(await parentSees(p2, '/parent/ptm', 'UI meeting')), 'other class parent sees it');
  });
  await S.t('TC-FBK-20', 'Smoke', 'Submit feedback, reload', 'Stored once and listed Open', async () => {
    await K.go(P, '/teacher/feedback'); await open('Submit Feedback');
    await fill('subject', 'UI feedback'); await fill('body', 'Details here'); await submit('fb-form');
    await K.go(P, '/teacher/feedback'); K.eq((await text()).split('UI feedback').length - 1, 1, 'listed');
  });
  await S.t('TC-SYL-20', 'Smoke', 'Tick a topic with a note, then check as parent', 'Stored with note; teacher sees note after reload; parent sees progress but not the note', async () => {
    const expand = async () => { await K.go(P, '/teacher/syllabus'); await P.getByRole('button', { name: c5A, exact: true }).click(); await K.w(500); const r0 = P.locator('button.sy-row').first(); if ((await r0.getAttribute('aria-expanded')) !== 'true') await r0.click(); await K.w(600); const d = P.locator('details.sy-chapter:visible').first(); if ((await d.getAttribute('open')) === null) await d.locator('summary').click(); await K.w(300); };
    await expand();
    await P.locator('.sy-check[aria-checked=false]:visible').first().click(); await K.w(600);
    await drawer().locator('textarea').fill('secret staff note'); await drawer().getByRole('button', { name: 'Save' }).click();
    await K.w(2000);
    const r = await mine('topic_progress', { note: 'secret staff note' }); K.ok(r.some((x) => x.note === 'secret staff note'), 'note not stored: ' + JSON.stringify(r.map((x) => x.note)));
    await expand(); K.ok((await text()).includes('secret staff note'), 'teacher cannot see the note');
    await K.go(p1.p, '/parent/syllabus'); await K.w(2000); await p1.p.getByText('Mathematics').first().click().catch(() => {}); await K.w(600);
    K.ok(!(await p1.p.locator('#content').innerText()).includes('secret staff note'), 'parent sees the note');
  });
  await S.t('TC-SEC-20', 'Security', 'Console and failed requests during all journeys', 'None', async () => { K.ok(!t.log.console.length && !t.log.net.length, [...t.log.console, ...t.log.net].slice(0, 4).join(' ;; ')); });
  await S.done(); process.exit(0);
})().catch((e) => { console.error(e.message.slice(0, 600)); process.exit(1); });
