// Day 3, class teacher: test + marks (39/40 pass-mark edge, one blank), upcoming test, exam marks sheet (one subject part-marked),
// online class (missing link refused), parent meeting, feedback about one student. Safe to re-run: existing titles are skipped.
const { L, logins, wait, shot, choose } = require('./common.cjs'); const g = L.guard('d3-teacher');
const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
const CAST = [
  { key: 'A1_T1', slug: 'crescent-model', subject: 'Mathematics', title: 'Addition and subtraction to 100', topics: 'Exercise 4 and 5: carrying and borrowing', next: 'Shapes around us', nextTopics: 'Circle, square, triangle: chapter 6' },
  { key: 'B1_T1', slug: 'margalla-heights', subject: 'English', title: 'Naming words and doing words', topics: 'Unit 3 grammar and reading', next: 'Short story reading', nextTopics: 'Unit 4, pages 30 to 36' },
  { key: 'C1_T1', slug: 'riverside-academy', subject: 'English', title: 'Spelling and dictation', topics: 'Word list 7 and 8', next: 'Reading aloud', nextTopics: 'Lesson 5' },
  { key: 'D1_T1', slug: 'green-valley', subject: 'Mathematics', title: 'Multiplication tables 2 to 6', topics: 'Exercise 7', next: 'Measuring length', nextTopics: 'Unit 6' },
];
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const todo = (process.argv[2] || 'test,next,marks,exam,online,ptm,feedback').split(',');
  for (const c of CAST.filter(c => !process.argv[3] || c.key === process.argv[3])) {
    const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); let p;
    try {
      const me = (await s.from('profiles').select('id,school_id,campus_id').eq('email', u[c.key + '_EMAIL']).single()).data;
      const r0 = await L.uiLogin(ctx, `/${c.slug}/login`, u[c.key + '_EMAIL'], u[c.key + '_PW']); p = r0.page;
      const go = async route => { await p.goto(g.app + route, { waitUntil: 'networkidle', timeout: 60000 }); await wait(3500); };
      const d = () => p.locator('.drawer.open').last();
      const sel = (name, label) => choose(p, d().locator(`.ss-wrap:has([name=${name}])`), label);
      const sent = async (path, click) => { const res = p.waitForResponse(x => x.url().includes(path) && x.request().method() !== 'GET', { timeout: 30000 }).catch(() => null); await click(); const r = await res; await wait(2000); return r ? { status: r.status(), body: await r.json().catch(() => null), sent: r.request().postDataJSON() } : { status: 0 }; };
      const step = async (name, fn) => { if (!todo.includes(name)) return; try { await Promise.race([fn(), new Promise((_, no) => setTimeout(() => no(new Error('step timed out after 120 s')), 120000).unref())]); } catch (e) { out(false, 'd3-' + name, `${c.key}: ${e.message.replace(/\s+/g, ' ').slice(0, 300)}`); await shot(p, `d3-fail-${c.key}-${name}`); } };
      const has = async (table, col, val) => ((await s.from(table).select('id').eq('school_id', me.school_id).eq(col, val)).data || []).length > 0;

      for (const [name, title, topics, today] of [['test', c.title, c.topics, true], ['next', c.next, c.nextTopics, false]]) await step(name, async () => {
        if (await has('tests', 'title', title)) return;
        await go('/teacher/tests'); await p.locator('#content button.btn-primary').first().click(); await wait(1200);
        await sel('subject', c.subject);
        if (today) { const box = d().locator('[name=date]').first(); const [y, mo, dd] = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10).split('-').map(Number); await box.click(); await wait(400); await p.selectOption('[aria-label="Select year"]', String(y)); await p.selectOption('[aria-label="Select month"]', String(mo)); await p.locator('[aria-label="Select month"]').locator('xpath=ancestor::div[.//span[text()="Su"]][1]').getByRole('button', { name: String(dd), exact: true }).click(); await wait(400); }
        await d().locator('[name=time]').fill(today ? '09:00' : '11:00'); await d().locator('[name=marks]').fill(today ? '100' : '25'); await d().locator('[name=dur]').fill('40');
        await d().locator('[name=title]').fill(title); await d().locator('textarea[name=topics]').fill(topics);
        const r = await sent('/api/teacher/tests', () => d().locator('button[type=submit]').click());
        out(r.status > 0 && r.status < 300, 'd3-test', `${c.key} "${title}" ${r.sent?.date} ${r.status} ${r.body?.error || ''}`);
      });
      await step('marks', async () => {
        const t = (await s.from('tests').select('*').eq('school_id', me.school_id).eq('title', c.title).single()).data;
        if (((await s.from('test_marks').select('student_id').eq('test_id', t.id)).data || []).length) return;
        await go('/teacher/tests'); await p.getByRole('button', { name: /^List/ }).first().click().catch(() => {}); await wait(800);
        await p.getByText(c.title, { exact: true }).filter({ visible: true }).first().click(); await wait(1200);
        await d().getByRole('button', { name: 'Marks', exact: true }).click(); await wait(2500);
        const boxes = d().locator('input.mk-in'); const n = await boxes.count();
        await boxes.nth(0).fill('101'); const bad = await sent('/api/teacher/test-marks', () => d().getByRole('button', { name: /Save Marks/i }).click());
        out(bad.status === 0, 'd3-marks-over-total', `${c.key}: 101 of 100 ${bad.status === 0 ? 'refused on screen' : 'was sent: ' + bad.status}`);
        const vals = [39, 40, 72, 88, 65, 91, 54, 78];
        for (let i = 0; i < n; i++) await boxes.nth(i).fill(i === n - 1 && n > 2 ? '' : String(vals[i % vals.length]));
        await shot(p, `d3-${c.key}-marks`);
        const r = await sent('/api/teacher/test-marks', () => d().getByRole('button', { name: /Save Marks/i }).click());
        const rows = (await s.from('test_marks').select('*').eq('test_id', t.id)).data; const after = (await s.from('tests').select('status,avg_score,pass_pct').eq('id', t.id).single()).data;
        out(r.status < 300, 'd3-marks', `${c.key}: ${r.status}, class ${n}, stored ${rows.length}, ${JSON.stringify(after)}`);
      });
      await step('exam', async () => {
        await go('/teacher/exams'); const content = p.locator('#content');
        const pickFilter = (name, label) => choose(p, content.locator(`.ss-wrap:has([name=${name}])`), label);
        await pickFilter('term', 'Final Term').catch(() => {});
        for (const [i, subject, leaveLast] of [[0, c.subject, false], [1, c.subject === 'English' ? 'Mathematics' : 'English', true]]) {
          await content.locator('.ss-wrap:has([name=subject])').click(); await wait(350); await p.locator('.ss-list:visible .ss-opt-lbl').filter({ hasText: new RegExp('^\\s*' + subject + '( ✓)?\\s*$') }).first().click(); await wait(1500);
          const rows = content.locator('table.t-marks-tbl tbody tr'); const n = await rows.count();
          if (await rows.nth(0).locator('input').nth(0).inputValue()) continue;
          for (let k = 0; k < n; k++) { if (leaveLast && k === n - 1) continue; const w = [27, 28, 55, 61, 48, 66, 40, 58][(k + i) % 8]; await rows.nth(k).locator('input').nth(0).fill(String(w)); await rows.nth(k).locator('input').nth(1).fill(String([12, 12, 24, 26][(k + i) % 4])); }
          const r = await sent('/api/teacher/exam-marks', () => content.getByRole('button', { name: /Save Marks/i }).click());
          out(r.status > 0 && r.status < 300, 'd3-exam-marks', `${c.key} ${subject}: ${r.status}, ${leaveLast ? n - 1 : n}/${n} entered ${r.body?.error || ''}`); await shot(p, `d3-${c.key}-exam-${i}`);
        }
      });
      await step('online', async () => {
        if (((await s.from('online_classes').select('id').eq('school_id', me.school_id)).data || []).length) return;
        await go('/teacher/online'); await p.locator('#content button.btn-primary').first().click(); await wait(1200);
        await sel('subject', c.subject); await sel('platform', 'Google Meet');
        const none = await sent('/api/teacher/online-classes', () => d().locator('button[type=submit]').click());
        const msg = await d().locator('.form-error').innerText().catch(() => '');
        out(none.status === 0 && /link/i.test(msg), 'd3-online-no-link', `${c.key}: ${none.status === 0 ? 'refused: ' + msg : 'was sent: ' + none.status}`);
        await d().locator('[name=link]').fill('https://meet.google.com/qkd-wfmt-' + c.key.slice(0, 1).toLowerCase() + 'rs');
        const r = await sent('/api/teacher/online-classes', () => d().locator('button[type=submit]').click());
        out(r.status > 0 && r.status < 300, 'd3-online', `${c.key}: ${r.status} ${r.sent?.date || ''} ${r.body?.error || ''}`);
      });
      await step('ptm', async () => {
        await go('/teacher/ptm'); if (/Reading progress and homework habits/.test(await p.locator('#content').innerText())) return;
        await p.locator('#content button.btn-primary').first().click(); await wait(1500);
        await d().locator('input[name=kid]').first().check({ force: true }); await d().locator('[name=venue]').fill('Room 1');
        await d().locator('textarea[name=agenda]').fill('Reading progress and homework habits');
        const r = await sent('/api/admin/ptms', () => d().locator('button[type=submit]').click());
        out(r.status > 0 && r.status < 300, 'd3-ptm', `${c.key}: ${r.status} ${r.sent?.date || ''} ${r.body?.error || ''}`);
      });
      await step('feedback', async () => {
        if (((await s.from('student_feedback').select('id').eq('school_id', me.school_id)).data || []).length) return;
        await go('/teacher/feedback'); await p.getByText('About Students', { exact: false }).first().click(); await wait(2500);
        await p.getByRole('button', { name: /Add Student Feedback/i }).click(); await wait(1200);
        const first = c.key === 'A1_T1' ? 'Ahmad Khan' : null;
        await d().locator('.ss-wrap:has([name=studentId])').click(); await wait(400);
        const opt = first ? p.locator('.ss-list:visible .ss-opt-lbl', { hasText: first }) : p.locator('.ss-list:visible .ss-opt-lbl', { hasText: '·' });
        const who = await opt.first().innerText(); await opt.first().click(); await wait(400);
        await d().locator('textarea[name=note]').fill('Participates well in class and helps classmates. Please practise ten minutes of reading at home each evening.');
        await d().locator('.ss-wrap:has([name=type])').click(); await wait(400); await p.locator('.ss-list:visible .ss-opt-lbl', { hasText: 'Appreciation' }).click(); await wait(300);
        const r = await sent('/api/teacher/student-feedback', () => d().locator('button[type=submit]').click());
        out(r.status > 0 && r.status < 300, 'd3-feedback', `${c.key} about ${who}: ${r.status} ${r.body?.error || ''}`);
      });
      if (r0.errs.length) out(false, 'd3-teacher-console', `${c.key}: ${r0.errs.slice(0, 2).join(' | ')}`);
    } catch (e) { out(false, 'd3-teacher', `${c.key}: ${e.message.replace(/\s+/g, ' ').slice(0, 250)}`); }
    await ctx.close();
  }
  await b.close();
})();
