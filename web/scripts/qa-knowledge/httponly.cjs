// Local, app on :3012. The sign-in token is out of reach of page scripts; sign-in, reload, token refresh, sign-out and password reset still work. Temporary school, removed after.
const fs = require('fs'), path = require('path'); const W = path.resolve(__dirname, '../..');
const env = {}; for (const l of fs.readFileSync(W + '/.env.local', 'utf8').split('\n')) { const m = l.match(/^([A-Z_0-9]+)=(.*)$/); if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const url = env.NEXT_PUBLIC_SUPABASE_URL; if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('local only');
const app = 'http://127.0.0.1:3012'; const { createClient } = require(W + '/node_modules/@supabase/supabase-js'); const S = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const { chromium } = require(require(W + '/scripts/design-qa/roles.cjs').PW);
let failed = 0; const check = (ok, n) => { if (!ok) failed++; console.log((ok ? 'PASS ' : 'FAIL ') + n); }; const wait = ms => new Promise(z => setTimeout(z, ms));
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
const users = [];
(async () => {
  const slug = 'qa-cookie-tmp'; let sid;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    sid = must(await S.from('schools').insert({ name: 'QA Cookie', slug, status: 'Active', principal_email: 'qa-cookie@example.com', monthly_fee_pkr: 1000, enabled_roles: { group: true, teacher: true, accountant: true, parent: true, admin: true } }).select('id').single()).id;
    const ins = async (t, row) => must(await S.from(t).insert(row).select('id').single()).id;
    const campus = await ins('campuses', { school_id: sid, name: 'Main', slug: 'main' }), north = await ins('campuses', { school_id: sid, name: 'North', slug: 'north' });
    const session = await ins('academic_sessions', { school_id: sid, name: '2026-27', term: 'Term 1', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true });
    const person = async (key, role, camp = campus, school = sid) => { const email = `qa-cookie-${key}@example.com`, password = 'Tmp-' + Math.random().toString(36).slice(2) + '9!'; const id = must(await S.auth.admin.createUser({ email, password, email_confirm: true })).user.id; users.push(id); must(await S.from('profiles').upsert({ id, role, full_name: 'QA ' + key, email, school_id: school, campus_id: camp, is_active: true })); return { id, email, password }; };
    const who = { superadmin: await person('sa', 'superadmin', null, null), owner: await person('owner', 'group', null), admin: await person('admin', 'admin'), accountant: await person('acct', 'accountant'), teacher: await person('teacher', 'teacher'), parent: await person('parent', 'parent') };
    const mk = async (camp, grade, subject, child, roll, teacher) => {
      const ses2 = session, scope = { school_id: sid, campus_id: camp, session_id: ses2 };
      const cls = await ins('classes_sections', { ...scope, grade, section: 'A', capacity: 30, teacher_id: teacher });
      const cs = await ins('class_subjects', { ...scope, class_id: cls, subject, teacher_id: teacher });
      const per = await ins('timetable_periods', { ...scope, position: roll, start_time: ['08:00', '09:00', '10:00'][roll - 1], end_time: ['08:40', '09:40', '10:40'][roll - 1] });
      for (const day of [1, 2, 3, 4, 5, 6]) await ins('timetable_slots', { ...scope, class_id: cls, day, period_id: per, class_subject_id: cs });
      const st = await ins('students', { ...scope, class_id: cls, class_name: grade + '-A', admission_no: 'QAC-' + roll, full_name: child, roll_no: roll, guardian_name: 'QA Guardian', guardian_phone: '+923001234567' });
      const test = await ins('tests', { ...scope, class_name: grade + '-A', subject, test_date: '2026-12-15', title: subject + ' test', total_marks: 20, status: 'Completed' });
      must(await S.from('test_marks').insert({ test_id: test, student_id: st, school_id: sid, campus_id: camp, obtained: 15 }));
      return st;
    };
    const mine = await mk(campus, 'Class One', 'Mathematics', 'Walk Child', 1, who.teacher.id);
    await mk(campus, 'Class Two', 'Geography', 'Other Class Child', 2, null);
    await mk(north, 'Class Three', 'Chemistry', 'Other Campus Child', 3, null);
    must(await S.from('parent_students').insert({ school_id: sid, parent_id: who.parent.id, student_id: mine }));
    const login = async u => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); await p.goto(`${app}/${u === who.superadmin ? 'login' : slug + '/login'}`, { waitUntil: 'networkidle' }); await p.locator('input[type=email]').fill(u.email); await p.locator('input[type=password]').fill(u.password); await p.locator('form button[type=submit]').first().click(); await wait(6000); return p; };
    const auth = async (p) => (await p.context().cookies()).filter((c) => /^sb-.*-auth-token/.test(c.name));
    for (const [role, home] of [['superadmin', '/super-admin'], ['owner', '/owner'], ['admin', '/admin'], ['accountant', '/accountant'], ['teacher', '/teacher'], ['parent', '/parent']]) {
      const p = await login(who[role]); const c = await auth(p);
      const seen = await p.evaluate(() => document.cookie + JSON.stringify(localStorage) + JSON.stringify(sessionStorage));
      check(new URL(p.url()).pathname === home && c.length && c.every((x) => x.httpOnly) && !/auth-token|access_token|refresh_token|eyJ/.test(seen), `${role}: signed in at ${new URL(p.url()).pathname}; token hidden from scripts (${c.map((x) => x.httpOnly)})`);
      await p.reload({ waitUntil: 'networkidle' }); await wait(2000); check(new URL(p.url()).pathname === home, `${role}: still signed in after reload`);
      // An expired access token is renewed by the server, and the new cookie is hidden too.
      const name = c[0].name.replace(/\.\d+$/, ''); const raw = c.sort((a, b) => a.name.localeCompare(b.name)).map((x) => x.value).join(''); const sess = JSON.parse(raw.startsWith('base64-') ? Buffer.from(raw.slice(7), 'base64url').toString() : decodeURIComponent(raw));
      await p.context().clearCookies({ name: /^sb-/ }); await p.context().addCookies([{ name, value: 'base64-' + Buffer.from(JSON.stringify({ ...sess, expires_at: 1 })).toString('base64url'), domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Lax' }]);
      await p.goto(app + home, { waitUntil: 'networkidle' }); await wait(2000); const d = await auth(p);
      check(new URL(p.url()).pathname === home && d.length && d.every((x) => x.httpOnly), `${role}: expired token renewed, ${new URL(p.url()).pathname}`);
      await p.locator('#topbar button[aria-haspopup], #profile-btn, header button:has-text("QA ")').first().click(); await wait(600); await p.getByText(/^Logout|^Log out|^Sign out$/).first().click(); await wait(4000);
      await p.goto(app + home, { waitUntil: 'networkidle' }); await wait(1500);
      check(!(await auth(p)).length && new URL(p.url()).pathname !== home, `${role}: sign-out removes the cookie; ${home} now goes to ${new URL(p.url()).pathname}`);
    }
    const x = await b.newContext(); const xp = await x.newPage(); await xp.goto(app + '/login');
    const evil = await x.request.post(app + '/api/auth/session', { headers: { origin: 'https://evil.example' }, data: { access_token: 'a', refresh_token: 'b' } });
    check(evil.status() === 403, 'another site cannot plant a session: ' + evil.status());
    const junk = await x.request.post(app + '/api/auth/session', { headers: { origin: app }, data: { access_token: 'a.b.c', refresh_token: 'b' } });
    check(junk.status() === 401, 'a made-up token is refused: ' + junk.status());
    const wrong = await b.newContext(); const wp = await wrong.newPage(); await wp.goto(app + '/login', { waitUntil: 'networkidle' }); await wp.locator('input[type=email]').fill(who.teacher.email); await wp.locator('input[type=password]').fill(who.teacher.password); await wp.locator('form button[type=submit]').first().click(); await wait(5000);
    check(!(await auth(wp)).length && /School accounts must sign in/.test(await wp.locator('body').innerText()), 'a refused sign-in leaves no cookie and says why');
    const link = await S.auth.admin.generateLink({ type: 'recovery', email: who.teacher.email }); const next = 'Tmp-new-' + Math.random().toString(36).slice(2) + '9!';
    await wp.goto(`${app}/reset-password?token_hash=${link.data.properties.hashed_token}&type=recovery`, { waitUntil: 'networkidle' }); const boxes = wp.locator('input[type=password]'); await boxes.nth(0).fill(next); await boxes.nth(1).fill(next); await wp.locator('form button[type=submit]').first().click(); await wait(5000);
    const again = await login({ ...who.teacher, password: next }); check(new URL(again.url()).pathname === '/teacher', 'password reset works and the new password signs in');
  } catch (e) { failed++; console.log('CRASH', e.message.split('\n')[0]); } finally {
    await b.close();
    const row = (await S.from('platform_settings').select('value').eq('key', 'video_guides').maybeSingle()).data;
    const mineG = (row?.value || []).filter((g) => g.title === 'QA Walk Guide');
    if (mineG.length) { await S.storage.from('video-guides').remove(mineG.map((g) => g.videoPath).filter(Boolean)); await S.from('platform_settings').update({ value: row.value.filter((g) => g.title !== 'QA Walk Guide') }).eq('key', 'video_guides'); }
    if (sid) for (const t of ['test_marks', 'tests', 'timetable_slots', 'timetable_periods', 'class_subjects', 'parent_students', 'students', 'classes_sections', 'notification_logs']) await S.from(t).delete().eq('school_id', sid);
    for (const id of users) { await S.from('profiles').delete().eq('id', id); await S.auth.admin.deleteUser(id); }
    if (sid) { for (const t of ['academic_sessions', 'campuses']) await S.from(t).delete().eq('school_id', sid); const d = await S.from('schools').delete().eq('id', sid); console.log('cleanup', d.error?.message || 'ok'); }
  }
  console.log(failed ? failed + ' FAILED' : 'ALL PASS');
})();
