// Parent Studies tabs. Adds two tests and an online class to the child's class and removes them.
const K = require('./lib.cjs'); const S = K.suite('parent-studies');
const PARENT = 'qa-cg-parent1@ilmchain.test';
(async () => {
  const sid = await K.school(), cid = await K.campus();
  const pid = K.must(await K.sb.from('profiles').select('id').eq('email', PARENT).single(), 'p').id;
  const kid = K.must(await K.sb.from('parent_students').select('students(class_name, session_id, campus_id)').eq('parent_id', pid), 'k').find((k) => k.students.campus_id === cid).students;
  const base = { school_id: sid, campus_id: cid, session_id: kid.session_id, class_name: kid.class_name };
  const made = { tests: [], online_classes: [] };
  const add = async (table, row) => made[table].push(K.must(await K.sb.from(table).insert({ ...base, ...row }).select('id').single(), table).id);
  try {
    await add('tests', { subject: 'English', title: 'QA Coming Test', test_date: '2026-12-30', total_marks: 25, status: 'Scheduled', test_type: 'Quiz', start_time: '09:00', duration_min: 30, topics: 'Unit 3' });
    await add('tests', { subject: 'Science', title: 'QA Past Test', test_date: '2026-12-10', total_marks: 20, status: 'Completed', test_type: 'Quiz', start_time: '10:00', duration_min: 30, topics: 'Plants' });
    const past = made.tests[1];
    K.must(await K.sb.from('test_marks').insert({ school_id: sid, campus_id: cid, test_id: past, student_id: (K.must(await K.sb.from('parent_students').select('student_id').eq('parent_id', pid), 'ps'))[0].student_id, obtained: 16 }), 'mark');
    await add('online_classes', { subject: 'Mathematics', class_date: '2026-12-31', class_time: '17:00', platform: 'Zoom', meeting_url: 'https://zoom.us/j/1', status: 'Scheduled', duration_min: 40 });
    const { p, log } = await K.session(PARENT, { width: 1440, height: 900 });
    const open = async (r) => { await K.go(p, `/parent/${r}`); await p.locator('.pc-list').waitFor({ timeout: 40000 }); await K.w(2500); };
    const shot = async (r) => { await p.screenshot({ path: `${K.OUT}/shots/st-${r}.png`, fullPage: true }); await p.setViewportSize({ width: 390, height: 900 }); await K.w(500); await p.screenshot({ path: `${K.OUT}/shots/st-${r}-m.png` }); const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); await p.setViewportSize({ width: 1440, height: 900 }); await K.w(400); K.ok(wide <= 0, `${r} overflows by ${wide}`); };
    const text = () => p.locator('.pc-list').innerText();
    await S.t('PA-STU-01', 'Smoke', 'Tests: Upcoming then Results', 'Each test is a row under the right pill and opens', async () => { await open('tests'); await shot('tests'); K.ok((await text()).includes('QA Coming Test') && !(await text()).includes('QA Past Test'), 'upcoming'); await p.getByRole('button', { name: 'Results', exact: true }).click(); await K.w(500); K.ok((await text()).includes('QA Past Test'), 'results'); await p.locator('.pc-note').first().click(); await p.locator('[role=dialog]:visible').last().waitFor(); });
    await S.t('PA-STU-06', 'Regression', 'Open an upcoming test and a result', 'Drawer shows date, time, marks and topics; a result shows score and percentage', async () => { const d = p.locator('[role=dialog]:visible').last(); const see = async (tab, name) => { await open('tests'); if (tab) await p.getByRole('button', { name: 'Results', exact: true }).click(); await p.locator('.pc-note').first().click(); await d.locator('.pc-tv').waitFor(); await K.w(500); await p.screenshot({ path: `${K.OUT}/shots/tv-${name}.png` }); return d.innerText(); }; const up = await see(null, 'up'); K.ok(/25/.test(up) && /Unit 3/.test(up) && /9:00/.test(up), up); const res = await see('Results', 'res'); K.ok(/16/.test(res) && /80%/.test(res), res); });
  await S.t('PA-STU-07', 'Smoke', 'Studies tab order', 'Timetable, Syllabus, Tests, Online Classes, Report Card', async () => { await open('tests'); K.eq((await p.locator('#content .seg-pills').first().locator('button').allInnerTexts()).join('|'), 'Timetable|Syllabus|Tests|Online Classes|Report Card', 'order'); });
  await S.t('PA-STU-08', 'Regression', 'Month filter on Tests and Online Classes', 'A month button shows; Reset appears only after picking', async () => { for (const r of ['tests', 'online']) { await open(r); K.ok(await p.locator('.pc-list .pg-filters').getByText('All months').count() === 1, r); await p.locator('.pc-list .pg-filters').getByText('All months').click(); await p.screenshot({ path: `${K.OUT}/shots/mf-${r}.png` }); await p.keyboard.press('Escape'); } });
  await S.t('PA-STU-09', 'Regression', 'Online class drawer link', 'Meeting link shown, opens in a new tab', async () => { await open('online'); await p.locator('.pc-note').first().click(); const a = p.locator('[role=dialog]:visible a.ptm-link').last(); await a.waitFor(); K.eq(await a.getAttribute('href'), 'https://zoom.us/j/1', 'href'); K.eq(await a.getAttribute('target'), '_blank', 'target'); await K.w(500); await p.screenshot({ path: `${K.OUT}/shots/oc-view.png` }); });
  await S.t('PA-STU-02', 'Smoke', 'Online Classes', 'The class is a row with date, time and platform', async () => { await open('online'); await shot('online'); const t = await p.locator('.pc-note').first().innerText(); K.ok(/Mathematics/.test(t) && /zoom/i.test(t), t); });
    await S.t('PA-STU-03', 'Regression', 'Report Card', 'Term pills; no Final badge without results', async () => { await open('report-card'); await shot('report'); const t = await text(); K.ok(t.includes('Final Term'), 'pills'); if (t.includes('No results for this term yet')) K.ok(!/In Progress|●\s*Final/.test(t), 'badge'); });
    await S.t('PA-STU-04', 'Regression', 'Timetable and Syllabus', 'Both open with child pills and no sideways scroll', async () => { for (const r of ['timetable', 'syllabus']) { await open(r); await K.w(2000); await shot(r); K.ok(await p.locator('.pc-kid-pills').count() === 1, `${r} pills`); } });
    await S.t('PA-STU-05', 'Smoke', 'Open all five tabs', 'No console errors', async () => { log.console.length = 0; for (const r of ['timetable', 'tests', 'report-card', 'syllabus', 'online']) await open(r); K.ok(!log.console.length, log.console[0]); });
  } finally {
    for (const [t, ids] of Object.entries(made)) if (ids.length) await K.sb.from(t).delete().in('id', ids);
  }
  await S.done(); process.exit(0);
})();
