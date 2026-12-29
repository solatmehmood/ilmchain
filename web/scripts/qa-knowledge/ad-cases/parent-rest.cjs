// Parent: menu and tabs, How To Use, child pills, Latest Results, complaint filters. Removes what it adds.
const fs = require('fs');
const K = require('./lib.cjs'); const S = K.suite('parent-rest');
const PARENT = 'qa-cg-parent1@ilmchain.test', SUBJ = 'QA rest complaint';
const PAGES = [['Overview', null, '/parent'], ['Fees And Payments', null, '/parent/fees'], ['Homework And Notices', null, '/parent/diary'],
  ['Studies And Results', 'Timetable', '/parent/timetable'], ['Studies And Results', 'Syllabus', '/parent/syllabus'], ['Studies And Results', 'Tests', '/parent/tests'], ['Studies And Results', 'Online Classes', '/parent/online'], ['Studies And Results', 'Report Card', '/parent/report-card'],
  ['Feedback And Meetings', 'Teacher Feedback', '/parent/remarks'], ['Feedback And Meetings', 'Complaints And Feedback', '/parent/complaints'], ['Feedback And Meetings', 'Parent Meetings', '/parent/ptm']];
(async () => {
  const sid = await K.school(), cid = await K.campus(), ses = (await K.sessionId()).id;
  const pid = K.must(await K.sb.from('profiles').select('id').eq('email', PARENT).single(), 'p').id;
  const kids = K.must(await K.sb.from('parent_students').select('student_id, students(full_name, class_name, campus_id, admission_no)').eq('parent_id', pid), 'k').filter((k) => k.students.campus_id === cid).sort((a, b) => a.students.admission_no.localeCompare(b.students.admission_no));
  const tests = [];
  try {
    for (let i = 1; i <= 4; i++) {
      const id = K.must(await K.sb.from('tests').insert({ school_id: sid, campus_id: cid, session_id: ses, class_name: kids[0].students.class_name, subject: 'English', title: `QA Result ${i}`, test_date: `2026-12-0${i}`, total_marks: 20, status: 'Completed', test_type: 'Quiz' }).select('id').single(), 't').id;
      tests.push(id);
      K.must(await K.sb.from('test_marks').insert({ school_id: sid, campus_id: cid, test_id: id, student_id: kids[0].student_id, obtained: 10 + i }), 'm');
    }
    const { p, log } = await K.session(PARENT, { width: 1440, height: 900 });
    const ready = async () => { await p.locator('#content .pc-home').first().waitFor({ timeout: 60000 }); await K.w(1500); };
    await S.t('PA-NAV-01', 'Smoke', 'Open each menu item and tab, desktop and phone', 'Six menu items; every page opens; right item and tab highlighted; no overflow', async () => {
      await K.go(p, '/parent'); await ready(); K.eq(await p.locator('#sidebar .nav-item').count(), 6, 'menu items');
      for (const [item, tab, route] of PAGES) {
        await p.locator('#sidebar .nav-item', { hasText: item }).click();
        if (tab) await p.locator('#content .seg-pills').first().getByRole('button', { name: tab, exact: true }).click();
        await p.waitForURL((u) => new URL(u).pathname === route, { timeout: 30000 }); await K.w(900);
        K.ok(await p.locator('#sidebar .nav-item.on', { hasText: item }).count() === 1, `${route} menu highlight`);
        if (tab) K.ok((await p.locator('#content .seg-pills').first().locator('button.on, button.active, button[aria-selected=true], button[aria-pressed=true]').first().innerText()).trim() === tab, `${route} tab highlight`);
      }
      await p.setViewportSize({ width: 390, height: 844 });
      for (const [, , route] of PAGES) { await K.go(p, route); await K.w(700); K.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${route} overflow`); }
      await p.locator('#bnav button, #bnav a', { hasText: 'More' }).first().click(); await K.w(600); await p.screenshot({ path: `${K.OUT}/shots/nav-phone.png` });
      K.eq(await p.locator('#sidebar .nav-item').count(), 6, 'phone menu');
      await p.setViewportSize({ width: 1440, height: 900 });
    });
    await S.t('PA-NAV-02', 'Regression', 'Sidebar, How To Use; then profile menu', 'Guides open, item highlighted; no How To Use in profile menu', async () => {
      await K.go(p, '/parent'); await ready(); await p.locator('#sidebar .nav-item', { hasText: 'How To Use' }).click();
      await p.waitForURL((u) => new URL(u).pathname === '/parent/guides', { timeout: 30000 }); await K.w(1200); await p.screenshot({ path: `${K.OUT}/shots/nav-guides.png` }); K.ok((await p.locator('#content').innerText()).length > 100, 'empty guides'); K.eq(await p.locator('#sidebar .nav-item.on', { hasText: 'How To Use' }).count(), 1, 'highlight'); await p.locator('header').getByText('Parent / Student').click(); await K.w(600); K.eq(await p.getByRole('menuitem', { name: /How To Use/ }).count(), 0, 'profile menu item');
    });
    const overview = async () => { await K.go(p, '/parent'); await ready(); };
    const pill = async (k) => { await p.locator('.pc-kid-pills button', { hasText: k.students.full_name }).click(); await K.w(900); };
    await S.t('PA-OVR-01', 'Regression', 'Pick each child pill', 'Lists change to that child', async () => {
      await overview(); await pill(kids[0]); const a = await p.locator('#content').innerText(); K.ok(a.includes('QA Result 4'), 'first child results');
      await pill(kids[1]); const b = await p.locator('#content').innerText(); K.ok(!b.includes('QA Result 4'), 'second child shows first child result'); K.ok((await p.locator('.pc-kid-pills button.on, .pc-kid-pills button.active, .pc-kid-pills button[aria-selected=true], .pc-kid-pills button[aria-pressed=true]').innerText()).includes(kids[1].students.full_name), 'pill highlight');
    });
    await S.t('PA-OVR-02', 'Regression', 'Child with four results', 'Latest Results shows 3 newest and "See all results"', async () => {
      await overview(); await pill(kids[0]); const x = await p.locator('#content').innerText(); for (const i of [4, 3, 2]) K.ok(x.includes(`QA Result ${i}`), `result ${i}`); K.ok(!x.includes('QA Result 1'), 'fourth row shown'); K.ok(x.includes('See all results'), 'no see all');
      await p.screenshot({ path: `${K.OUT}/shots/ovr-results.png`, fullPage: true }); await p.getByText('See all results').click(); await p.waitForURL((u) => new URL(u).pathname === '/parent/tests', { timeout: 30000 });
    });
    await S.t('PA-CON-02', 'Regression', 'Status dropdown/pill and month filter, then open a row', 'Only matching rows; drawer opens; Export follows filters', async () => {
      const r = await K.api(p.context(), 'POST', '/api/parent/feedback', { type: 'Complaint', subject: SUBJ, detail: 'QA detail', category: 'Transport', aboutStudentId: kids[0].student_id }); K.ok(r.status < 300, `post ${r.status}`);
      await K.go(p, '/parent/complaints'); await ready(); const c = p.locator('#content'); const row = c.locator('.pc-note', { hasText: SUBJ });
      const tab = (n) => c.locator('.seg-pills').last().getByRole('button', { name: n, exact: true }).click().then(() => K.w(500));
      await tab('Resolved'); K.eq(await row.count(), 0, 'resolved'); await tab('Open'); K.eq(await row.count(), 1, 'open');
      const exp = async () => { const [d] = await Promise.all([p.waitForEvent('download'), c.getByRole('button', { name: 'Export' }).click()]); return fs.readFileSync(await d.path(), 'utf8'); };
      K.ok((await exp()).includes(SUBJ), 'export open'); await tab('Resolved'); K.ok(!(await exp()).includes(SUBJ), 'export resolved'); await tab('All');
      const month = async (m) => { await c.locator('.pg-filters').getByRole('button', { name: 'Month', exact: true }).click(); await p.getByRole('button', { name: new RegExp(`^${m}$`) }).first().click(); await K.w(500); };
      await month('Jan'); K.eq(await row.count(), 0, 'January'); K.ok(!(await exp()).includes(SUBJ), 'export January'); await c.getByRole('button', { name: 'Reset' }).click(); await K.w(500);
      await row.click(); const d = p.locator('[role=dialog]:visible .pc-tv'); await d.waitFor(); await K.w(600); await p.screenshot({ path: `${K.OUT}/shots/con-drawer.png` }); K.ok((await d.innerText()).includes('QA detail'), 'drawer');
    });
    await S.t('PA-REST-NET', 'Regression', 'Console during the run', 'No errors', async () => { K.ok(!log.console.length, log.console[0]); });
  } finally {
    await K.sb.from('issues').delete().eq('school_id', sid).eq('subject', SUBJ);
    if (tests.length) await K.sb.from('tests').delete().in('id', tests);
  }
  await S.done(); process.exit(0);
})().catch((e) => { console.log(e.message.split('\n')[0]); process.exit(1); });
