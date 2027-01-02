// Day 2: every class teacher reads today's schedule, marks attendance, posts homework and ticks one syllabus topic.
// Safe to re-run: attendance already saved and a diary title already posted are skipped.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d2-teachers'); const fs = require('fs'), path = require('path');
const SLUG = { A: 'crescent-model', B: 'margalla-heights', C: 'riverside-academy', D: 'green-valley' };
const HOMEWORK = [
  ['English', 'Reading: page 42', 'Read page 42 aloud twice at home and copy five new words with their meanings.'],
  ['Mathematics', 'Practice sums, exercise 6', 'Solve questions 1 to 8 of exercise 6 in the homework copy. Show each step.'],
  ['Urdu', 'سبق ۵ کے سوالات', 'سبق نمبر ۵ کے سوالات کے جواب کاپی میں لکھیں اور املا یاد کریں۔'],
];
(async () => {
  const u = logins(); const b = await L.launch(); const file = path.join(L.OUT, 'd2-attendance.json'); const sheet = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
  const keys = Object.keys(u).filter(k => /^[ABCD]\d_T\d_EMAIL$/.test(k)).map(k => k.slice(0, -6));
  if (process.env.ONLY) keys.splice(0, keys.length, ...keys.filter(k => k.startsWith(process.env.ONLY)));
  let n = 0;
  for (const k of keys) {
    const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const i = n++;
    try {
      const { page: p, errs } = await L.uiLogin(ctx, `/${SLUG[k[0]]}/login`, u[k + '_EMAIL'], u[k + '_PW']);
      await p.goto(g.app + '/teacher/timetable', { waitUntil: 'networkidle' }); await wait(2500); await shot(p, `d2-${k}-timetable`);
      // attendance
      await p.goto(g.app + '/teacher/attendance', { waitUntil: 'networkidle' }); await wait(5000);
      const rows = p.locator('#content tr', { has: p.locator('.att-btns') });
      const total = await rows.count(); const day = async () => (await L.api(ctx, 'GET', `/api/teacher/attendance?date=2026-12-30`)).json;
      if (!sheet[k]) {
        await p.locator('#content button', { hasText: 'Mark All Present' }).click(); await wait(500);
        const marks = [[1 + (i % (total - 1)), 'Absent'], ...(i % 2 ? [[(i + 3) % total, 'Late']] : []), ...(i % 3 === 0 ? [[(i + 5) % total, 'Leave']] : [])];
        const set = {};
        for (const [r, label] of marks) { if (set[r]) continue; set[r] = label; await rows.nth(r).locator('.att-btns button', { hasText: label }).click(); }
        const res = p.waitForResponse(x => x.url().includes('/api/teacher/attendance') && x.request().method() === 'POST', { timeout: 40000 });
        await p.getByRole('button', { name: /Save Attendance/ }).click(); const r = await res; await wait(1500);
        const c = { total, Absent: 0, Late: 0, Leave: 0 }; Object.values(set).forEach(v => c[v]++); c.Present = total - c.Absent - c.Late - c.Leave; c.status = r.status();
        sheet[k] = c; fs.writeFileSync(file, JSON.stringify(sheet, null, 1));
        L.log(r.status() < 300 ? 'PASS' : 'FAIL', 'd2-attendance', `${k}: ${r.status()} ${JSON.stringify(c)}`);
      }
      // homework
      await p.goto(g.app + '/teacher/diary', { waitUntil: 'networkidle' }); await wait(3500);
      const [subject, title, body] = HOMEWORK[i % 3];
      if (!(await p.locator('#content').innerText()).includes(title)) {
        await p.locator('#content button.btn-primary').first().click(); await wait(900); const d = p.locator('.drawer.open');
        const sub = d.locator('.ss-wrap:has([name=subject])'); await sub.click(); await wait(350); await p.locator('.ss-list:visible .ss-opt-lbl', { hasText: subject }).first().click(); await wait(300);
        await d.locator('input[name=title]').fill(title); await d.locator('textarea[name=body]').fill(body);
        const res = p.waitForResponse(x => x.url().includes('/api/teacher/diary') && x.request().method() === 'POST', { timeout: 40000 });
        await d.locator('button[type=submit]').click(); const r = await res; await wait(1500);
        L.log(r.status() < 300 ? 'PASS' : 'FAIL', 'd2-diary', `${k}: ${r.status()} ${subject}`);
      }
      // syllabus page
      await p.goto(g.app + '/teacher/syllabus', { waitUntil: 'networkidle' }); await wait(3000); await shot(p, `d2-${k}-syllabus`);
      if (errs.length) L.log('FAIL', 'd2-teacher-console', `${k}: ${errs.slice(0, 2).join(' | ')}`);
    } catch (e) { L.log('FAIL', 'd2-teacher', `${k}: ${e.message.split('\n')[0].slice(0, 200)}`); }
    await ctx.close();
  }
  await b.close();
})();
