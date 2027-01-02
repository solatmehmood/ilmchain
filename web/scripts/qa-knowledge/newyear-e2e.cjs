// Local, app on :3012. The real Start New Year through the API: promote, repeat, pass out; subjects, slots and period times carried over. Temporary school, removed after.
const fs = require('fs'), path = require('path'); const W = path.resolve(__dirname, '../..');
const env = {}; for (const l of fs.readFileSync(W + '/.env.local', 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const url = env.NEXT_PUBLIC_SUPABASE_URL; if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('local only');
const app = 'http://127.0.0.1:3012'; const { createClient } = require(W + '/node_modules/@supabase/supabase-js'); const S = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { chromium } = require(require(W + '/scripts/design-qa/roles.cjs').PW);
let failed = 0; const check = (ok, n) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }; const wait = ms => new Promise(z => setTimeout(z, ms));
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const users = [];
(async () => {
  const slug = 'qa-year-tmp'; let sid;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    sid = must(await S.from('schools').insert({ name: 'QA Year', slug, status: 'Active', principal_email: 'qa-year@example.com', monthly_fee_pkr: 1000, enabled_roles: { group: true, teacher: true, accountant: true, parent: true, admin: true } }).select('id').single()).id;
    const ins = async (t, row) => must(await S.from(t).insert(row).select('id').single()).id;
    const campus = await ins('campuses', { school_id: sid, name: 'Main', slug: 'main' }), north = await ins('campuses', { school_id: sid, name: 'North', slug: 'north' });
    const session = await ins('academic_sessions', { school_id: sid, name: '2026-27', term: 'Term 1', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true });
    const person = async (key, role, camp = campus, school = sid) => { const email = `qa-year-${key}@example.com`, password = 'Tmp-' + Math.random().toString(36).slice(2) + '9!'; const id = must(await S.auth.admin.createUser({ email, password, email_confirm: true })).user.id; users.push(id); must(await S.from('profiles').upsert({ id, role, full_name: 'QA ' + key, email, school_id: school, campus_id: camp, is_active: true })); return { id, email, password }; };
    const who = { superadmin: await person('sa', 'superadmin', null, null), owner: await person('owner', 'group', null), admin: await person('admin', 'admin'), accountant: await person('acct', 'accountant'), teacher: await person('teacher', 'teacher'), parent: await person('parent', 'parent') };
    const mk = async (camp, grade, subject, child, roll, teacher) => {
      const ses2 = session, scope = { school_id: sid, campus_id: camp, session_id: ses2 };
      const cls = await ins('classes_sections', { ...scope, grade, section: 'A', capacity: 30, teacher_id: teacher });
      const cs = await ins('class_subjects', { ...scope, class_id: cls, subject, teacher_id: teacher });
      const per = await ins('timetable_periods', { ...scope, position: roll, start_time: ['08:00', '09:00', '10:00'][roll - 1], end_time: ['08:40', '09:40', '10:40'][roll - 1] });
      for (const day of [1, 2, 3, 4, 5, 6]) await ins('timetable_slots', { ...scope, class_id: cls, day, period_id: per, class_subject_id: cs });
      const st = await ins('students', { ...scope, class_id: cls, class_name: grade + '-A', admission_no: 'QAY-' + roll, full_name: child, roll_no: roll, guardian_name: 'QA Guardian', guardian_phone: '+923001234567' });
      const test = await ins('tests', { ...scope, class_name: grade + '-A', subject, test_date: '2026-12-15', title: subject + ' test', total_marks: 20, status: 'Completed' });
      must(await S.from('test_marks').insert({ test_id: test, student_id: st, school_id: sid, campus_id: camp, obtained: 15 }));
      return st;
    };
    const mine = await mk(campus, 'Class One', 'Mathematics', 'Walk Child', 1, who.teacher.id);
    const second = await mk(campus, 'Class Two', 'Geography', 'Other Class Child', 2, null);
    const third = await mk(campus, 'Class Three', 'Chemistry', 'Leaving Child', 3, null);
    must(await S.from('parent_students').insert({ school_id: sid, parent_id: who.parent.id, student_id: mine }));
    const login = async u => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); await p.goto(`${app}/${u === who.superadmin ? 'login' : slug + '/login'}`, { waitUntil: 'networkidle' }); await p.locator('input[type=email]').fill(u.email); await p.locator('input[type=password]').fill(u.password); await p.locator('form button[type=submit]').first().click(); await wait(6000); return p; };
    const cls = must(await S.from('classes_sections').select('id,grade').eq('school_id', sid));
    const one = cls.find((c) => c.grade === 'Class One').id;
    const per = must(await S.from('timetable_periods').select('id').eq('school_id', sid).eq('position', 1).single()).id;
    must(await S.from('timetable_period_times').insert({ school_id: sid, campus_id: campus, session_id: session, period_id: per, class_id: one, day: 1, start_time: '08:00', end_time: '08:40', skip: false }));
    const ad = await login(who.admin);
    const post = async (data) => { const r = await ad.context().request.post(app + '/api/promotion', { headers: { origin: app }, data, timeout: 120000 }); return [r.status(), await r.text()]; };
    const items = [{ student_id: mine, action: 'promote', to_class: 'Class Two-A' }, { student_id: second, action: 'repeat', to_class: null }, { student_id: third, action: 'pass_out', to_class: null }];
    let [st, t] = await post({ action: 'submit', items }); check(st < 300, 'campus confirms the plan ' + st + ' ' + t.slice(0, 160));
    [st, t] = await post({ action: 'start_year', name: '2027-28', start_date: '2027-04-01', end_date: '2028-03-31' }); check(st < 300, 'start new year ' + st + ' ' + t.slice(0, 160));
    const now = must(await S.from('academic_sessions').select('id,name').eq('school_id', sid).eq('is_default', true).single()); check(now.id !== session, 'new session is current: ' + now.name);
    const kids = Object.fromEntries(must(await S.from('students').select('full_name,class_name,is_active,session_id').eq('school_id', sid)).map((k) => [k.full_name, k]));
    check(kids['Walk Child'].class_name === 'Class Two-A' && kids['Walk Child'].session_id === now.id, 'promoted child is in Class Two-A');
    check(kids['Other Class Child'].class_name === 'Class Two-A' && kids['Other Class Child'].session_id === now.id, 'repeating child stays in Class Two-A');
    check(!kids['Leaving Child'].is_active, 'passed-out child is no longer active');
    for (const table of ['classes_sections', 'class_subjects', 'timetable_periods', 'timetable_slots', 'timetable_period_times']) { const count = async (x) => (await S.from(table).select('*', { count: 'exact', head: true }).eq('school_id', sid).eq('session_id', x)).count; const [o, n] = [await count(session), await count(now.id)]; check(o > 0 && n === o, `${table}: ${o} old, ${n} new`); }
    const te = await login(who.teacher); await te.goto(app + '/teacher/timetable', { waitUntil: 'networkidle' }); await wait(2500); check(/Mathematics/.test(await te.locator('body').innerText()), 'teacher still sees the timetable in the new year');
  } catch (e) { failed++; console.log('CRASH', e.message.split('\n')[0]); } finally {
    await b.close();
    const row = (await S.from('platform_settings').select('value').eq('key', 'video_guides').maybeSingle()).data;
    const mineG = (row?.value || []).filter((g) => g.title === 'QA Walk Guide');
    if (mineG.length) { await S.storage.from('video-guides').remove(mineG.map((g) => g.videoPath).filter(Boolean)); await S.from('platform_settings').update({ value: row.value.filter((g) => g.title !== 'QA Walk Guide') }).eq('key', 'video_guides'); }
    if (sid) for (const t of ['test_marks', 'tests', 'timetable_slots', 'timetable_periods', 'class_subjects', 'timetable_period_times', 'parent_students', 'promotion_items', 'promotion_batches', 'students', 'classes_sections', 'notification_logs']) await S.from(t).delete().eq('school_id', sid);
    for (const id of users) { await S.from('profiles').delete().eq('id', id); await S.auth.admin.deleteUser(id); }
    if (sid) { for (const t of ['academic_sessions', 'campuses']) await S.from(t).delete().eq('school_id', sid); const d = await S.from('schools').delete().eq('id', sid); console.log('cleanup', d.error?.message || 'ok'); }
  }
  console.log(failed ? failed + ' FAILED' : 'ALL PASS');
})();
