// Live-DB check of the syllabus/timetable API + RLS (local Docker DB only). Creates QA-prefixed rows and removes them at the end.
// Usage: APP_URL=http://localhost:3011 QA_ALLOW_SUPABASE=1 node web/scripts/qa-knowledge/schedule-live-check.cjs
// Logins come from web/.env.qa.local (git-ignored): QA_ADMIN_*, QA_TEACHER_*, QA_TEACHER2_*, QA_PARENT_*. Nothing is printed except PASS/FAIL lines.
const fs = require('fs'), path = require('path');
const { guard } = require('./_guard.cjs');
process.env.NEXT_PUBLIC_BACKEND = process.env.NEXT_PUBLIC_BACKEND || 'supabase';
const { app } = guard('schedule-live-check');
const PW = process.env.PLAYWRIGHT_CORE || (process.env.HOME + '/.nvm/versions/node/v26.15.0/lib/node_modules/@playwright/cli/node_modules/playwright-core');
const { chromium } = require(PW);
try { fs.readFileSync(path.resolve(__dirname, '../../.env.qa.local'), 'utf8').split('\n').forEach(l => { const m = l.match(/^(QA_[A-Z0-9_]+)=(.*)$/); if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].trim(); }); } catch {}
const SLUG = process.env.QA_SCHOOL_SLUG || 'apex-public-school';
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + extra}`); };

async function login(browser, key) {
  const email = process.env[`QA_${key}_EMAIL`], pw = process.env[`QA_${key}_PASSWORD`];
  if (!email || !pw) throw new Error(`QA_${key}_EMAIL/PASSWORD missing in web/.env.qa.local`);
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(`${app}/${SLUG}/login`, { waitUntil: 'networkidle', timeout: 90000 }).catch(() => {});
  await page.locator('input[type=email]').fill(email); await page.locator('input[type=password]').fill(pw);
  await page.locator('button:has-text("Sign In")').click(); await page.waitForURL(u => !/login/.test(u.pathname), { timeout: 60000 });
  const me = await ctx.request.get(`${app}/api/auth/me`).then(r => r.json());
  return { ctx, req: ctx.request, id: me.user?.id };
}
const j = async (r) => ({ status: r.status(), body: await r.json().catch(() => ({})) });
const post = (c, url, data) => c.req.post(app + url, { data }).then(j);
const del = (c, url) => c.req.delete(app + url).then(j);
const get = (c, url) => c.req.get(app + url).then(j);

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true });
  const anon = await browser.newContext(); check('anonymous GET /api/schedule is 401', (await anon.request.get(app + '/api/schedule').then(r => r.status())) === 401);
  const admin = await login(browser, 'ADMIN'), t1 = await login(browser, 'TEACHER'), t2 = await login(browser, 'TEACHER2'), par = await login(browser, 'PARENT');
  const created = { cs: [], slots: [], periods: [], topics: [] };
  try {
    const snap = (await get(admin, '/api/schedule')).body;
    check('admin snapshot has classes and teachers', snap.classes?.length >= 2 && snap.teachers?.length >= 2, JSON.stringify({ c: snap.classes?.length, t: snap.teachers?.length }));
    const [A, B] = snap.classes;
    const csA = await post(admin, '/api/admin/class-subjects', { classId: A.id, subject: 'QA Maths', teacherId: t1.id }); created.cs.push(csA.body.id);
    const csB = await post(admin, '/api/admin/class-subjects', { classId: B.id, subject: 'QA Maths', teacherId: t1.id }); created.cs.push(csB.body.id);
    check('admin assigns subjects with a teacher', csA.status === 200 && csB.status === 200, JSON.stringify([csA, csB]));
    const bad = await post(admin, '/api/admin/class-subjects', { classId: A.id, subject: '   ', teacherId: null });
    check('blank subject is rejected (400)', bad.status === 400);
    const p1 = await post(admin, '/api/admin/timetable', { kind: 'period', position: 18, label: 'QA P', start: '08:00', end: '08:40', isBreak: false }); created.periods.push(p1.body.id);
    const p2 = await post(admin, '/api/admin/timetable', { kind: 'period', position: 19, label: 'QA Break', start: '08:40', end: '09:00', isBreak: true }); created.periods.push(p2.body.id);
    check('admin creates a period and a break', p1.status === 200 && p2.status === 200, JSON.stringify([p1, p2]));
    const badP = await post(admin, '/api/admin/timetable', { kind: 'period', position: 20, label: 'x', start: '09:00', end: '08:00', isBreak: false });
    check('period ending before it starts is rejected (400)', badP.status === 400);
    const s1 = await post(admin, '/api/admin/timetable', { kind: 'slot', classId: A.id, day: 6, periodId: p1.body.id, classSubjectId: csA.body.id }); created.slots.push(s1.body.id);
    check('admin places a slot', s1.status === 200, JSON.stringify(s1));
    const s2 = await post(admin, '/api/admin/timetable', { kind: 'slot', classId: B.id, day: 6, periodId: p1.body.id, classSubjectId: csB.body.id });
    check('same teacher, same period, other class -> 409 clash', s2.status === 409 && /already has a class/i.test(s2.body.error || ''), JSON.stringify(s2));
    const s3 = await post(admin, '/api/admin/timetable', { kind: 'slot', classId: A.id, day: 6, periodId: p2.body.id, classSubjectId: csA.body.id });
    check('slot in a break period -> 409', s3.status === 409 && /break/i.test(s3.body.error || ''), JSON.stringify(s3));
    const s4 = await post(admin, '/api/admin/timetable', { kind: 'slot', classId: B.id, day: 6, periodId: p1.body.id, classSubjectId: csA.body.id });
    check('subject of another class -> 409', s4.status === 409, JSON.stringify(s4));
    const dcs = await del(admin, `/api/admin/class-subjects?id=${csA.body.id}`);
    check('deleting a subject that has a slot is blocked (409)', dcs.status === 409, JSON.stringify(dcs));

    // edge cases and concurrency
    const e1 = await post(admin, '/api/admin/timetable', { kind: 'slot', classId: A.id, day: 7, periodId: p1.body.id, classSubjectId: csA.body.id });
    check('day 7 is rejected (400)', e1.status === 400, JSON.stringify(e1));
    const e2 = await post(admin, '/api/admin/timetable', { kind: 'period', position: 21, label: 'x', start: '08:00', end: '09:00', isBreak: false });
    check('period position 21 is rejected (400)', e2.status === 400, JSON.stringify(e2));
    const e3 = await post(admin, '/api/admin/syllabus', { classSubjectId: csA.body.id, title: 'x'.repeat(201), term: 'Term 2', unit: '', position: 1 });
    check('201-character topic title is rejected (400)', e3.status === 400, JSON.stringify(e3));
    const e4 = await post(admin, '/api/admin/syllabus', { classSubjectId: csA.body.id, title: '   ', term: 'Term 2', unit: '', position: 1 });
    check('whitespace-only topic title is rejected (400)', e4.status === 400, JSON.stringify(e4));
    const html = '<img src=x onerror=alert(1)> اردو'; const e5 = await post(admin, '/api/admin/syllabus', { classSubjectId: csA.body.id, title: html, term: 'Term 2', unit: '', position: 9 }); created.topics.push(e5.body.id);
    const back = (await get(admin, '/api/schedule')).body.topics.find(t => t.id === e5.body.id);
    check('HTML/Urdu title is stored verbatim (rendered as text by React)', e5.status === 200 && back?.title === html, JSON.stringify(back));
    let doubleBooked = 0;
    for (let day = 1; day <= 5; day++) {
      const [r1, r2] = await Promise.all([
        post(admin, '/api/admin/timetable', { kind: 'slot', classId: A.id, day, periodId: p1.body.id, classSubjectId: csA.body.id }),
        post(admin, '/api/admin/timetable', { kind: 'slot', classId: B.id, day, periodId: p1.body.id, classSubjectId: csB.body.id }),
      ]);
      const won = [r1, r2].filter(r => r.status === 200); if (won.length > 1) doubleBooked++;
      for (const r of won) created.slots.push(r.body.id);
      if (won.length) await Promise.all(won.map(r => del(admin, `/api/admin/timetable?kind=slot&id=${r.body.id}`)));
      created.slots = created.slots.filter(id => !won.some(r => r.body.id === id));
    }
    check('concurrent requests never double-book a teacher (5 rounds)', doubleBooked === 0, `${doubleBooked} rounds double-booked`);
    // teacher scope
    const tp = await post(t1, '/api/admin/syllabus', { classSubjectId: csA.body.id, title: 'QA topic', term: 'Term 2', unit: 'QA', position: 1 }); created.topics.push(tp.body.id);
    check('teacher adds a topic to their own subject', tp.status === 200, JSON.stringify(tp));
    const tp2 = await post(t2, '/api/admin/syllabus', { classSubjectId: csA.body.id, title: 'QA intruder', term: 'Term 2', unit: '', position: 2 });
    check("other teacher cannot add a topic to someone else's subject (403)", tp2.status === 403, JSON.stringify(tp2));
    const tk2 = await post(t2, '/api/teacher/syllabus-progress', { topicId: tp.body.id });
    check("other teacher cannot tick someone else's topic (403)", tk2.status === 403, JSON.stringify(tk2));
    const fut = await post(t1, '/api/teacher/syllabus-progress', { topicId: tp.body.id, coveredOn: '2999-01-01' });
    check('future covered date is rejected (400)', fut.status === 400, JSON.stringify(fut));
    const tk1 = await post(t1, '/api/teacher/syllabus-progress', { topicId: tp.body.id });
    check('owner teacher ticks the topic', tk1.status === 200, JSON.stringify(tk1));
    const un2 = await del(t2, `/api/teacher/syllabus-progress?topicId=${tp.body.id}`);
    check("other teacher cannot untick someone else's topic (403)", un2.status === 403, JSON.stringify(un2));
    const ts = (await get(t1, '/api/schedule')).body;
    check('teacher snapshot shows the ticked topic', ts.progress?.some(p => p.topicId === tp.body.id) && ts.classSubjects?.some(c => c.id === csA.body.id));
    const unOwn = await del(t1, `/api/teacher/syllabus-progress?topicId=${tp.body.id}`);
    check('owner teacher can untick their own topic', unOwn.status === 200, JSON.stringify(unOwn));
    const noEmpty = await del(t1, `/api/teacher/syllabus-progress?topicId=${tp.body.id}`);
    check('unticking an untouched topic is a 403/404-style no-op, not a crash', noEmpty.status >= 400 && noEmpty.status < 500, JSON.stringify(noEmpty));
    const wr = await post(t1, '/api/admin/timetable', { kind: 'period', position: 17, label: 'x', start: '07:00', end: '07:30', isBreak: false });
    check('teacher cannot edit periods (403)', wr.status === 403, JSON.stringify(wr));
    const wc = await post(t1, '/api/admin/class-subjects', { classId: A.id, subject: 'QA x', teacherId: null });
    check('teacher cannot assign subjects (403)', wc.status === 403, JSON.stringify(wc));

    // parent scope
    const ps = (await get(par, '/api/schedule')).body, ids = new Set((ps.classes || []).map(c => c.id));
    check('parent sees fewer classes than the campus', ps.classes?.length >= 1 && ps.classes.length < snap.classes.length, JSON.stringify({ p: ps.classes?.length, all: snap.classes.length }));
    check('parent snapshot only contains their children\'s classes', (ps.slots || []).every(s => ids.has(s.classId)) && (ps.classSubjects || []).every(s => ids.has(s.classId)), 'foreign class rows visible');
    const pw = await post(par, '/api/admin/class-subjects', { classId: A.id, subject: 'QA p', teacherId: null });
    check('parent cannot write (403)', pw.status === 403, JSON.stringify(pw));

    // class-wise timings (migration 202612240004)
    const T = (classId, day, rows, copy = []) => post(admin, '/api/admin/timetable', { kind: 'times', classId, day, rows, copyToClassIds: copy });
    const late = await T(B.id, 6, [{ periodId: p1.body.id, start: '20:00', end: '20:40', skip: false }]);
    check('admin sets a class + weekday time override', late.status === 200 && late.body.saved === 1, JSON.stringify(late));
    const s5 = await post(admin, '/api/admin/timetable', { kind: 'slot', classId: B.id, day: 6, periodId: p1.body.id, classSubjectId: csB.body.id }); created.slots.push(s5.body.id);
    check('same teacher, same period number, different real time -> allowed', s5.status === 200, JSON.stringify(s5));
    const clash = await T(B.id, 6, [{ periodId: p1.body.id, start: '08:05', end: '08:35', skip: false }]);
    check('override that overlaps the teacher\'s other class -> 409', clash.status === 409 && /teacher/i.test(clash.body.error || ''), JSON.stringify(clash));
    const still = (await get(admin, '/api/schedule')).body.periodTimes?.find(t => t.periodId === p1.body.id && t.classId === B.id && t.day === 6);
    check('refused save left the old override in place (atomic)', still?.start?.startsWith('20:00'), JSON.stringify(still));
    const off = await T(A.id, 6, [{ periodId: p1.body.id, start: '08:00', end: '08:40', skip: true }]);
    check('"no period" while a lesson is placed -> 409', off.status === 409 && /lesson/i.test(off.body.error || ''), JSON.stringify(off));
    const rev = await T(A.id, 6, [{ periodId: p1.body.id, start: '09:00', end: '08:00', skip: false }]);
    check('end before start -> 400', rev.status === 400, JSON.stringify(rev));
    const badId = await T(A.id, 6, [{ periodId: 'not-a-uuid', start: '08:00', end: '08:40', skip: false }]);
    check('bad period id -> 400', badId.status === 400, JSON.stringify(badId));
    const badDay = await T(A.id, 9, []);
    check('day 9 -> 400', badDay.status === 400, JSON.stringify(badDay));
    const copyAll = await T(null, null, [], [B.id]);
    check('copy list without a class -> 400', copyAll.status === 400, JSON.stringify(copyAll));
    const tw = await post(t1, '/api/admin/timetable', { kind: 'times', classId: A.id, day: 6, rows: [], copyToClassIds: [] });
    check('teacher cannot save timings (403)', tw.status === 403, JSON.stringify(tw));
    const pw2 = await post(par, '/api/admin/timetable', { kind: 'times', classId: A.id, day: 6, rows: [], copyToClassIds: [] });
    check('parent cannot save timings (403)', pw2.status === 403, JSON.stringify(pw2));
    const ts2 = (await get(t1, '/api/schedule')).body;
    check('teacher snapshot carries the timings', ts2.periodTimes?.some(t => t.periodId === p1.body.id && t.classId === B.id), JSON.stringify(ts2.periodTimes?.length));
    const ps2 = (await get(par, '/api/schedule')).body;
    check('parent snapshot only carries timings for their classes', (ps2.periodTimes || []).every(t => t.classId === null || ids.has(t.classId)), 'foreign class timing visible');
    const refuse = await T(B.id, 6, []);
    check('clearing an override that would clash the placed lesson with another class is refused (409)', refuse.status === 409, JSON.stringify(refuse));
    await del(admin, `/api/admin/timetable?kind=slot&id=${s5.body.id}`);
    const cleared = await T(B.id, 6, []);
    check('empty save clears the scope', cleared.status === 200 && !(await get(admin, '/api/schedule')).body.periodTimes?.some(t => t.periodId === p1.body.id && t.classId === B.id), JSON.stringify(cleared));
  } finally {
    for (const id of created.topics) await del(admin, `/api/admin/syllabus?id=${id}`);
    for (const id of created.slots) await del(admin, `/api/admin/timetable?kind=slot&id=${id}`);
    for (const id of created.cs) await del(admin, `/api/admin/class-subjects?id=${id}`);
    for (const id of created.periods) await del(admin, `/api/admin/timetable?kind=period&id=${id}`);
    const after = (await get(admin, '/api/schedule')).body;
    check('cleanup left no QA rows', !(after.classSubjects || []).some(c => /^QA /.test(c.subject)) && !(after.periods || []).some(p => /^QA/.test(p.label)));
    await browser.close();
  }
  console.log(fails ? `\nSUMMARY: ${fails} FAILED` : '\nSUMMARY: all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERROR', e.message); process.exit(2); });
