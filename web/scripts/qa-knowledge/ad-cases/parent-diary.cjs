// Parent Diary page: rows, type pills, month filter. Adds three entries to the child's class and removes them.
const K = require('./lib.cjs'); const S = K.suite('parent-diary');
const PARENT = 'qa-cg-parent1@ilmchain.test';
(async () => {
  const sid = await K.school(), cid = await K.campus();
  const pid = K.must(await K.sb.from('profiles').select('id').eq('email', PARENT).single(), 'p').id;
  const kids = K.must(await K.sb.from('parent_students').select('students(class_name, session_id, campus_id)').eq('parent_id', pid), 'k').map((k) => k.students);
  const rows = [['Homework', 'QA Homework', '2026-12-20', '2026-12-31'], ['Diary', 'QA Lesson', '2026-12-21', null], ['Notice', 'QA Old Notice', '2026-11-05', null]];
  const made = [];
  try {
    for (const k of kids.filter((x, i) => kids.findIndex((y) => y.class_name === x.class_name) === i)) for (const [entry_type, title, entry_date, due_date] of rows)
      made.push(K.must(await K.sb.from('diary_entries').insert({ school_id: sid, campus_id: cid, session_id: k.session_id, class_name: k.class_name, subject: 'English', entry_type, title, instructions: 'Read page 10 and answer the questions.', entry_date, due_date }).select('id').single(), 'ins').id);
    const { p, log } = await K.session(PARENT, { width: 1440, height: 900 });
    const open = async () => { await K.go(p, '/parent/diary'); await p.locator('.pc-note').first().waitFor({ timeout: 40000 }); };
    const n = () => p.locator('.pc-note').count();
    await S.t('PA-DIA-01', 'Smoke', 'Open Diary and click an entry', 'Full entry opens', async () => { await open(); await p.screenshot({ path: K.OUT + '/shots/diary-new.png', fullPage: true });  await p.setViewportSize({ width: 390, height: 900 }); await K.w(600); await p.screenshot({ path: K.OUT + '/shots/diary-new-m.png' }); await p.setViewportSize({ width: 1440, height: 900 }); await K.w(600); await p.locator('.pc-note', { hasText: 'QA Homework' }).click(); const d = p.locator('[role=dialog]:visible').last(); await d.waitFor(); K.ok((await d.innerText()).includes('QA Homework'), 'drawer'); });
    await S.t('PA-DIA-02', 'Regression', 'Pick the Homework pill', 'Only homework is listed', async () => { await open(); await p.getByRole('button', { name: 'Homework', exact: true }).click(); await K.w(400); K.ok((await p.locator('.pc-note').allInnerTexts()).every((t) => /homework/i.test(t)) && (await n()) >= 1, 'rows'); });
    await S.t('PA-DIA-03', 'Regression', 'Pick a month, then Reset', 'Only that month is listed; Reset brings all back', async () => { await open(); await p.getByRole('button', { name: 'All', exact: true }).click(); const all = await n(); await p.getByRole('button', { name: 'Month', exact: true }).click(); await p.getByRole('button', { name: /^Nov$/ }).first().click(); await K.w(500); K.eq(await n(), 1, 'month'); await p.getByRole('button', { name: 'Reset' }).click(); await K.w(400); K.eq(await n(), all, 'reset'); });
    await S.t('PA-DIA-04', 'Smoke', 'Open the page', 'No console errors', async () => { log.console.length = 0; await open(); K.ok(!log.console.length, log.console[0]); });
  } finally {
    if (made.length) await K.sb.from('diary_entries').delete().in('id', made);
  }
  await S.done(); process.exit(0);
})();
