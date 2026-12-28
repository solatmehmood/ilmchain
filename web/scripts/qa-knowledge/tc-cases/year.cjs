// The full new-year rollover, then the older shared-shell checks. Changes the fixture school for good: run last on a fresh seed.
const K = require('./lib.cjs'); const { F, sb, pkt, must } = K;
const S = K.suite('year');
(async () => {
  const t = await K.as('t1'), P = t.p, t2 = await K.as('t2'), t4 = await K.as('t4'), admin = await K.as('admin'), admin2 = await K.as('admin2'), p1 = await K.as('p1');
  const c5A = F.c['5A'].name, c6A = F.c['6A'].name, kid = F.s['5A'][0].id;
  const txt = (p) => p.locator('#content').innerText();
  const open = async (who, route) => { await K.go(who.p, route); await K.w(2000); return txt(who.p); };
  const post = async (who, m, u, b) => K.api(who.ctx, m, u, b);
  const ok2 = async (who, m, u, b) => { const r = await post(who, m, u, b); K.ok(r.status < 300, `${u} ${r.status} ${JSON.stringify(r.json)}`); return r.json; };
  // Old-year data that must not show next year.
  await ok2(t, 'POST', '/api/teacher/diary', { class_name: c5A, subject: 'Mathematics', title: 'Old year homework', instructions: 'x', entry_type: 'Homework', due_date: pkt(2) });
  await ok2(t, 'POST', '/api/teacher/tests', { class_name: c5A, subject: 'Mathematics', title: 'Old year test', test_date: pkt(3), total_marks: 20, test_type: 'Quiz', start_time: '10:00', duration_min: 20, topics: 'Old' });
  await ok2(t, 'POST', '/api/teacher/exam-marks', { term: 'Mid-Term', subject: 'Mathematics', entries: [{ student_id: kid, obtained_marks: 64, total_marks: 100, written_marks: 44, practical_marks: 20 }] });

  await S.t('TC-EMP-20', 'Regression', 'Class teacher of a class with no students opens Exam Marks, Attendance, Promotion, Overview', 'Empty states; no undefined or errors', async () => {
    const ses = must(await sb.from('academic_sessions').select('id').eq('school_id', F.school).eq('is_default', true).single(), 's').id;
    const any = must(await sb.from('classes_sections').select('campus_id').eq('id', F.c['5A'].id).single(), 'c');
    const u4 = must(await sb.from('profiles').select('id').eq('email', K.email('t4')).single(), 'u').id;
    const row = must(await sb.from('classes_sections').insert({ school_id: F.school, campus_id: any.campus_id, session_id: ses, grade: 'Class Nine', section: 'A', teacher_id: u4 }).select('id').single(), 'ins');
    for (const pg of ['', '/attendance', '/exams', '/promotion', '/tests', '/diary']) { t4.log.console.length = 0; const x = await open(t4, '/teacher' + pg); K.ok(!/undefined|NaN/.test(x) && !t4.log.console.length, pg + ' ' + (t4.log.console[0] || x.slice(0, 100))); }
    must(await sb.from('classes_sections').delete().eq('id', row.id), 'del');
  });
  await S.t('TC-NTF-21', 'Regression', 'Open the bell, close it, reload', 'Read items stay read', async () => {
    await open(t, '/teacher'); const badge = () => P.locator('header button[aria-label*="otification"]').first().innerText();
    const before = (await badge()).trim(); K.ok(before, 'nothing unread to start with'); await P.locator('header button[aria-label*="otification"]').first().click(); await K.w(800); await P.locator('h1').first().click(); await K.w(800); K.eq((await badge()).trim(), '', 'after closing'); await open(t, '/teacher'); K.eq((await badge()).trim(), '', 'after reload'); return `badge ${before} cleared`;
  });
  await S.t('TC-AUT-20', 'Security', 'Signed out, open /teacher/diary, sign in; then a next link to another site', 'Lands on the page asked for; never leaves the app', async () => {
    const b = await require(K.L.PW).chromium.launch({ executablePath: '/usr/bin/google-chrome' });
    for (const [next, want] of [['/teacher/diary', '/teacher/diary'], ['https://example.com/x', '/teacher'], ['//example.com', '/teacher']]) {
      const p = await (await b.newContext()).newPage(); await p.goto(`${K.APP}/qa-teacher/login?next=${encodeURIComponent(next)}`, { waitUntil: 'networkidle' });
      await p.fill('input[type=email]', K.email('t1')); await p.fill('input[type=password]', K.L.TP); await p.keyboard.press('Enter'); await p.waitForURL((u) => !u.pathname.endsWith('/login'), { timeout: 30000 });
      const at = new URL(p.url()); K.eq(at.origin, K.APP, 'origin for ' + next); K.eq(at.pathname, want, 'path for ' + next);
    }
    await b.close();
  });
  await S.t('TC-SET-22', 'Security', 'Save a script or a non-image as the profile picture through the API', 'Refused', async () => {
    for (const v of ['javascript:alert(1)', 'http://example.com/a.png', 'data:text/html;base64,PGI+']) { const r = await post(t, 'PATCH', '/api/auth/me', { avatarUrl: v }); K.ok(r.status >= 400, `${v.slice(0, 20)} accepted ${r.status}`); }
  });
  await S.t('TC-A11Y-20', 'Regression', 'Text contrast on every Teacher page', 'Body text at least 4.5:1 (3:1 for large or disabled)', async () => {
    const bad = new Map();
    for (const pg of ['', 'attendance', 'timetable', 'syllabus', 'diary', 'online', 'tests', 'exams', 'ptm', 'feedback', 'promotion']) {
      await open(t, '/teacher' + (pg ? '/' + pg : ''));
      for (const x of await P.evaluate(() => {
        const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
        const lum = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
        const out = [];
        for (const e of document.querySelectorAll('#content *')) {
          if (!e.offsetParent || !/[\p{L}\p{N}]/u.test(e.textContent) || e.closest(':disabled, [aria-disabled=true], .out') || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
          let bg = [255, 255, 255, 1]; const chain = []; for (let n = e; n; n = n.parentElement) chain.unshift(rgba(getComputedStyle(n).backgroundColor));
          for (const c of chain) bg = [0, 1, 2].map((i) => c[i] * c[3] + bg[i] * (1 - c[3])).concat(1);
          const s = getComputedStyle(e), f = rgba(s.color), fg = [0, 1, 2].map((i) => f[i] * f[3] + bg[i] * (1 - f[3]));
          const a = lum(fg), b = lum(bg), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), px = parseFloat(s.fontSize);
          if (r < (px >= 24 || (px >= 18.6 && +s.fontWeight >= 700) ? 3 : 4.5)) out.push(`${e.tagName}.${String(e.className).slice(0, 24)} ${r.toFixed(2)} "${e.textContent.trim().slice(0, 18)}"`);
        }
        return out;
      })) bad.set(x.split(' ')[0], `${pg || 'overview'} ${x}`);
    }
    K.ok(!bad.size, `${bad.size}: ` + [...bad.values()].slice(0, 12).join('; '));
  });
  await S.t('TC-PRM-21', 'Smoke', 'Teacher recommends; School Admin sees it; both campuses confirm; new year starts', 'Students move as decided; recommendation and remark shown to Admin', async () => {
    await ok2(t, 'POST', '/api/promotion', { action: 'recommend', student_id: kid, recommendation: 'repeat', note: 'Year end remark' });
    await open(admin, '/admin/promotion'); await admin.p.locator('#content tbody tr', { hasText: c5A }).getByRole('button', { name: /Review/ }).click(); await K.w(1200);
    const row = (await admin.p.locator('#content tbody tr', { hasText: 'QA 5A Student 01' }).first().innerText()).replace(/\n/g, ' '); K.ok(/Repeat/.test(row) && row.includes('Year end remark'), 'admin row ' + row);
    const main = [...F.s['5A'].map((s, i) => (i === 0 ? { student_id: s.id, action: 'repeat', to_class: c5A } : { student_id: s.id, action: 'promote', to_class: c6A })), ...F.s['5B'].map((s) => ({ student_id: s.id, action: 'promote', to_class: c6A })), ...F.s['6A'].map((s) => ({ student_id: s.id, action: 'pass_out' }))];
    await ok2(admin, 'POST', '/api/promotion', { action: 'submit', items: main });
    await ok2(admin2, 'POST', '/api/promotion', { action: 'submit', items: F.s.N5.map((s) => ({ student_id: s.id, action: 'pass_out' })) });
    await ok2(admin, 'POST', '/api/promotion', { action: 'start_year', name: '2027-28', start_date: pkt(), end_date: pkt(365) });
    const kids = must(await sb.from('students').select('id,class_name,is_active').eq('school_id', F.school), 'st'); const by = new Map(kids.map((k) => [k.id, k]));
    K.eq(by.get(kid).class_name, c5A, 'repeater'); K.eq(by.get(F.s['5A'][1].id).class_name, c6A, 'promoted'); K.eq(by.get(F.s['6A'][0].id).is_active, false, 'passed out');
  });
  await S.t('TC-PRM-22', 'Regression', 'After the new year: every Teacher page for two class teachers, and the parent of the child', 'No old diary, tests or marks; no errors', async () => {
    const bad = [];
    for (const who of [t, t2]) for (const pg of ['', 'students', 'attendance', 'timetable', 'syllabus', 'diary', 'online', 'tests', 'exams', 'ptm', 'feedback', 'promotion']) {
      who.log.console.length = 0; who.log.net.length = 0; const x = await open(who, '/teacher' + (pg ? '/' + pg : ''));
      if (/undefined|NaN|Old year homework|Old year test/.test(x) || who.log.console.length || who.log.net.length) bad.push(`${who === t ? 't1' : 't2'} ${pg || 'overview'} ${who.log.net[0] || who.log.console[0] || x.match(/undefined|NaN|Old year \w+/)?.[0]}`);
    }
    await open(t, '/teacher/exams'); K.ok(!(await P.locator('#content tbody input').evaluateAll((els) => els.some((e) => e.value))), 'old marks still on the sheet');
    for (const pg of ['diary', 'tests', 'report-card']) { const x = await open(p1, '/parent/' + pg); if (/Old year|\b64\b/.test(x)) bad.push('parent ' + pg + ' shows the old year'); }
    K.ok(!bad.length, bad.slice(0, 6).join('; '));
  });
  await S.done(); process.exit(0);
})().catch((e) => { console.error(e.message.slice(0, 600)); process.exit(1); });
