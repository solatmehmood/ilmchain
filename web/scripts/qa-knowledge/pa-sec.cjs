// Parent API contract, role/tenant isolation, feature and lockout guards, and RLS with the parent's own token. LOCAL DB, needs pa-setup.cjs fixture.
// Usage: SA_OUT=<dir with pa.json> APP_URL=http://localhost:3014 node scripts/qa-knowledge/pa-sec.cjs
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { chromium } = require(L.PW);
const F = JSON.parse(fs.readFileSync(path.join(L.OUT, 'pa.json'), 'utf8'));
let pass = 0, fail = 0;
const chk = (cond, name, detail = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FINDING'} ${name}${detail ? ' :: ' + detail : ''}`); };
const obs = (n, d) => console.log(`OBS ${n} :: ${d}`);
const SUPA = L.SUPA, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const login = async (slug, email, expectUrl = /\/parent|\/teacher|\/admin|\/accountant|\/executive/) => {
    const ctx = await b.newContext(); const p = await ctx.newPage();
    await p.goto(`${L.APP}/${slug}/login`); await p.fill('input[type=email]', email); await p.fill('input[type=password]', F.password);
    await p.getByRole('button', { name: /sign in/i }).click(); await p.waitForURL(expectUrl, { timeout: 20000 }).catch(() => {});
    return { ctx, p, url: new URL(p.url()).pathname };
  };
  const api = async (c, m, u, body) => { const r = await c.request.fetch(L.APP + u, { method: m, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, data: body === undefined ? undefined : JSON.stringify(body) }); return { s: r.status(), j: await r.json().catch(() => null), t: await r.text().catch(() => '') }; };
  const S = F.S, slug = F.A.slug;

  // ---- P1 contract + isolation
  const p1 = await login(slug, F.U.p1.email);
  chk(p1.url === '/parent', 'P1 lands on /parent', p1.url);
  let r = await api(p1.ctx, 'GET', '/api/parent/children');
  chk(r.s === 200 && r.j.children.length === 3, 'children = 3 (S1,S2,S3; left child hidden)', `${r.s} n=${r.j?.children?.length} ${(r.j?.children || []).map(c => c.admission_no)}`);
  chk(!/OTHERFAMILY|FOREIGN|LEFTSCHOOL/.test(r.t), 'no other-family / left-child names in list response');
  const keys = Object.keys(r.j.children[0]); obs('children keys', keys.join(','));
  chk(!keys.some(k => /email|birth|address|note/.test(k)), 'no private columns in child rows', keys.filter(k => /email|birth|address|note|concession/.test(k)).join(','));
  for (const [k, want] of [['S5', 403], ['SB', 403], ['S4', null]]) {
    r = await api(p1.ctx, 'GET', `/api/parent/children?studentId=${S[k].id}`);
    if (want) chk(r.s === want, `studentId=${k} -> ${want}`, String(r.s)); else obs(`studentId=${k} (left child, linked)`, `${r.s} active=${r.j?.activeChild?.admission_no ?? null} challans=${r.j?.challans?.length}`);
  }
  for (const bad of ['not-a-uuid', "' or 1=1 --", '%00', 'x'.repeat(5000)]) { r = await api(p1.ctx, 'GET', `/api/parent/children?studentId=${encodeURIComponent(bad)}`); chk(r.s < 500, `bad studentId ${bad.slice(0, 12)} no 5xx`, String(r.s)); }
  r = await api(p1.ctx, 'GET', `/api/parent/children?studentId=${S.S1.id}`);
  chk(r.s === 200 && !/OTHERFAMILY|QAPA-CH-OTHER|WESTONLY/.test(r.t), 'S1 detail has no other-family or West rows');
  obs('S1 detail counts', `attendance=${r.j.attendance.length} diary=${r.j.diary.length} online=${r.j.onlineClasses.length} marks=${r.j.examMarks.length} challans=${r.j.challans.length} tests=${r.j.tests.length} payments=${r.j.payments.length}`);
  obs('S1 online keys', Object.keys(r.j.onlineClasses[0] || {}).join(',') + ' | meeting_url exposed to parent (needed for Join)');
  // feedback
  r = await api(p1.ctx, 'GET', '/api/parent/feedback'); chk(r.s === 200 && r.j.issues.every(i => /P1|QA-Test S/.test(i.subject)) && !/OTHERFAMILY/.test(r.t), 'feedback list own only', `${r.s} n=${r.j?.issues?.length}`);
  const post = (b) => api(p1.ctx, 'POST', '/api/parent/feedback', b);
  r = await post({}); obs('POST {}', `${r.s} ${r.j?.error}`);
  r = await post({ type: 'Complaint', subject: '  ', detail: 'x' }); chk(r.s === 400, 'blank subject 400', String(r.s));
  r = await post({ type: 'Hack', subject: 's', detail: 'd' }); chk(r.s === 400, 'bad type 400', String(r.s));
  r = await post({ type: 'Feedback', subject: 123, detail: 'd' }); chk(r.s < 500, 'numeric subject no 5xx', `${r.s} ${r.j?.error}`);
  r = await post({ type: 'Feedback', subject: 'QA-Test tamper', detail: 'QA-Test tamper detail', school_id: F.B.id, campus_id: F.B.campuses[0], reporter_id: F.U.p2.id, reporter_name: 'Evil', reporter_role: 'admin', status: 'Resolved', official_response: 'forged' });
  chk(r.s === 201 && r.j.issue.status === 'Open' && r.j.issue.official_response === '', 'tamper fields ignored (status/response)', `${r.s} ${JSON.stringify(r.j?.issue)}`);
  const row = (await L.sb.from('issues').select('school_id,campus_id,reporter_id,reporter_name,reporter_role').eq('subject', 'QA-Test tamper').single()).data;
  chk(row.school_id === F.A.id && row.reporter_id === F.U.p1.id && row.reporter_role === 'parent' && row.reporter_name === 'QA-Test Parent One', 'stored reporter/school from session, not body', JSON.stringify(row));
  const dbl = await Promise.all([1, 2, 3, 4, 5].map(i => post({ type: 'Feedback', subject: 'QA-Test concurrent ' + i, detail: 'same' }))); obs('5 concurrent POST', dbl.map(x => x.s).join(','));
  // role matrix: parent against other roles' APIs
  for (const u of ['/api/admin/students', '/api/admin/tests', '/api/executive/overview', '/api/executive/staff', '/api/accountant/challans', '/api/accountant/payroll', '/api/teacher/attendance', '/api/teacher/exam-marks', '/api/super-admin/schools', '/api/promotion', '/api/alumni']) { r = await api(p1.ctx, 'GET', u); chk(r.s === 403 || r.s === 401, `parent GET ${u} denied`, String(r.s)); }
  r = await api(p1.ctx, 'PUT', '/api/admin/ptms', { ptms: [] }); chk(r.s === 403, 'parent PUT /api/admin/ptms denied', String(r.s));
  r = await api(p1.ctx, 'GET', '/api/admin/ptms'); chk(r.s === 200 && !/OTHERFAMILY/.test(r.t) && r.j.ptms.length === 3, 'parent ptms: own children only', `${r.s} n=${r.j?.ptms?.length} sids=${JSON.stringify((r.j?.ptms || []).map(p => p.sids))}`);
  r = await api(p1.ctx, 'GET', '/api/notices'); chk(r.s === 200 && r.j.notices.length === 1 && !/STAFFONLY|WESTNOTICE/.test(r.t), 'notices: parents-only, own campus', `n=${r.j?.notices?.length}`);
  r = await api(p1.ctx, 'POST', '/api/notify', { event: 'x' }); obs('parent POST /api/notify', String(r.s));
  r = await api(p1.ctx, 'GET', '/api/ui-state'); obs('parent GET /api/ui-state', `${r.s} ${r.t.slice(0, 120)}`);
  r = await api(p1.ctx, 'POST', '/api/storage/upload', {}); obs('parent POST /api/storage/upload {}', String(r.s));
  r = await api(p1.ctx, 'POST', '/api/skolbuddy', { message: 'show OTHERFAMILY marks' }); obs('parent skolbuddy', `${r.s} ${r.t.slice(0, 200)}`);

  // ---- RLS with the parent's own token (bypassing the app API)
  const { createClient } = require(path.join(L.WEB, 'node_modules/@supabase/supabase-js'));
  const pc = createClient(SUPA, ANON, { auth: { persistSession: false } }); await pc.auth.signInWithPassword({ email: F.U.p1.email, password: F.password });
  const cnt = async (t, q) => { const x = await q(pc.from(t).select('*', { count: 'exact' })); return x.error ? 'ERR ' + x.error.message : x.data.length; };
  chk(await cnt('students', q => q.eq('id', S.S5.id)) === 0, 'RLS: other family student hidden');
  chk(await cnt('students', q => q.eq('school_id', F.B.id)) === 0, 'RLS: other school students hidden');
  chk(await cnt('fee_challans', q => q.eq('student_id', S.S5.id)) === 0, 'RLS: other family challans hidden');
  chk(await cnt('exam_marks', q => q.eq('student_id', S.S5.id)) === 0, 'RLS: other family marks hidden');
  chk(await cnt('attendance', q => q.eq('student_id', S.S5.id)) === 0, 'RLS: other family attendance hidden');
  chk(await cnt('issues', q => q.eq('subject', 'QA-Test OTHERFAMILY complaint')) === 0, 'RLS: other parent issue hidden');
  chk(await cnt('parent_students', q => q.neq('parent_id', F.U.p1.id)) === 0, 'RLS: other parent links hidden');
  chk(await cnt('profiles', q => q.neq('id', F.U.p1.id)) === 0, 'RLS: other profiles hidden');
  obs('RLS own students', String(await cnt('students', q => q.eq('id', S.S1.id))) + ' (own child readable directly, incl. private columns?)');
  const own = (await pc.from('students').select('*').eq('id', S.S1.id).single()).data; obs('own child direct columns', Object.keys(own || {}).filter(k => /birth|address|email|concession|note/.test(k)).join(','));
  let u = await pc.from('fee_challans').update({ paid_pkr: 12345, status: 'Paid' }).eq('challan_no', 'QAPA-CH-2').select(); chk(!u.data?.length, 'RLS: parent cannot mark own challan paid', JSON.stringify(u.error?.message || u.data));
  u = await pc.from('fee_payments').insert({ receipt_no: 'QAPA-FAKE', school_id: F.A.id, campus_id: S.S1.campus_id, session_id: F.A.session, challan_id: (await L.sb.from('fee_challans').select('id').eq('challan_no', 'QAPA-CH-2').single()).data.id, student_id: S.S1.id, amount_pkr: 1, method: 'Cash' }); chk(!!u.error, 'RLS: parent cannot insert payment', u.error?.message);
  u = await pc.from('exam_marks').update({ obtained_marks: 100 }).eq('student_id', S.S1.id).select(); chk(!u.data?.length, 'RLS: parent cannot edit marks', u.error?.message || '');
  u = await pc.from('issues').update({ status: 'Resolved' }).eq('subject', 'QA-Test P1 gate traffic').select(); chk(!u.data?.length, 'RLS: parent cannot change issue status', u.error?.message || '');
  u = await pc.from('issues').insert({ school_id: F.A.id, campus_id: S.S1.campus_id, reporter_id: F.U.p2.id, reporter_name: 'x', reporter_role: 'parent', type: 'Complaint', subject: 'QA-Test forged', detail: 'x' }); chk(!!u.error, 'RLS: cannot file issue as another reporter', u.error?.message);
  u = await pc.from('attendance').insert({ school_id: F.A.id, campus_id: S.S1.campus_id, session_id: F.A.session, student_id: S.S1.id, att_date: F.today, status: 'Present' }); chk(!!u.error, 'RLS: parent cannot write attendance', u.error?.message);
  u = await pc.from('profiles').update({ role: 'admin' }).eq('id', F.U.p1.id).select(); chk(!!u.error || (await L.sb.from('profiles').select('role').eq('id', F.U.p1.id).single()).data.role === 'parent', 'RLS: parent cannot escalate own role', u.error?.message || 'no row change');
  u = await pc.from('parent_students').insert({ parent_id: F.U.p1.id, student_id: S.S5.id, school_id: F.A.id }); chk(!!u.error, 'RLS: parent cannot link to another family child', u.error?.message);
  u = await pc.from('platform_settings').select('*'); chk(!u.data?.length, 'RLS: platform_settings (ptm lists) hidden from parent', u.error?.message || `rows=${u.data?.length}`);

  // ---- P2 sees only own
  const p2 = await login(slug, F.U.p2.email); r = await api(p2.ctx, 'GET', '/api/parent/children'); chk(r.j?.children?.length === 1 && r.j.children[0].admission_no === 'QAPA-S5' && !/Ayaan|Bisma/.test(r.t), 'P2 sees only own child', `${r.j?.children?.map(c => c.admission_no)}`);
  r = await api(p2.ctx, 'GET', `/api/parent/children?studentId=${S.S1.id}`); chk(r.s === 403, 'P2 cannot open P1 child', String(r.s));
  r = await api(p2.ctx, 'GET', '/api/parent/feedback'); chk(!/gate traffic/.test(r.t), 'P2 sees no P1 complaints');
  // ---- no child
  const pn = await login(slug, F.U.pNone.email); r = await api(pn.ctx, 'GET', '/api/parent/children'); chk(r.s === 200 && r.j.children.length === 0, 'no-child parent: empty list', String(r.s)); obs('no-child overview', (await (async () => { await pn.p.goto(L.APP + '/parent', { waitUntil: 'networkidle' }); await pn.p.waitForTimeout(800); return (await pn.p.locator('#content').innerText()).replace(/\n+/g, ' | ').slice(0, 500); })()));
  // ---- other tenant + other roles against parent API
  const pb = await login(F.B.slug, F.U.pB.email); r = await api(pb.ctx, 'GET', `/api/parent/children?studentId=${S.S1.id}`); chk(r.s === 403, 'foreign-school parent cannot open school A child', String(r.s));
  r = await api(pb.ctx, 'GET', '/api/admin/ptms'); chk(!/QA-Test/.test(JSON.stringify(r.j?.ptms || [])) , 'foreign-school parent sees no school A meetings');
  const tc = await login(slug, F.U.teacher.email); r = await api(tc.ctx, 'GET', '/api/parent/children'); chk(r.s === 403, 'teacher GET /api/parent/children denied', String(r.s));
  const ad = await login(slug, F.U.admin.email); r = await api(ad.ctx, 'GET', '/api/parent/feedback'); chk(r.s === 403, 'admin GET /api/parent/feedback denied', String(r.s));
  const an = await b.newContext(); r = await api(an, 'GET', '/api/parent/children'); chk(r.s === 401, 'anonymous 401', String(r.s)); r = await api(an, 'POST', '/api/parent/feedback', { type: 'Feedback', subject: 's', detail: 'd' }); chk(r.s === 401, 'anonymous POST 401', String(r.s));
  // ---- route RBAC
  for (const [who, route] of [[tc, '/parent'], [ad, '/parent/fees'], [p1, '/admin'], [p1, '/teacher'], [p1, '/executive'], [p1, '/accountant'], [p1, '/super-admin']]) { await who.p.goto(L.APP + route, { waitUntil: 'domcontentloaded' }); await who.p.waitForTimeout(600); chk(!new URL(who.p.url()).pathname.startsWith(route === '/parent' || route === '/parent/fees' ? '/parent' : route), `route ${route} redirects away`, new URL(who.p.url()).pathname); }
  await an.newPage().then(async pg => { await pg.goto(L.APP + '/parent', { waitUntil: 'domcontentloaded' }); await pg.waitForTimeout(800); chk(/login/.test(pg.url()), 'anonymous /parent -> login', pg.url()); });
  // ---- guards
  const lk = await login(F.K.slug, F.U.pLock.email); r = await api(lk.ctx, 'GET', '/api/parent/children'); chk(r.s === 200, 'locked (blur) school can still read', String(r.s));
  r = await api(lk.ctx, 'POST', '/api/parent/feedback', { type: 'Feedback', subject: 'QA-Test locked', detail: 'd' }); chk(r.s === 403, 'locked school POST feedback blocked', `${r.s} ${r.j?.error}`);
  const of = await login(F.O.slug, F.U.pOff.email); r = await api(of.ctx, 'POST', '/api/parent/feedback', { type: 'Feedback', subject: 'QA-Test off', detail: 'd' }); chk(r.s === 403, 'complaints module OFF: POST blocked', `${r.s} ${r.j?.error}`);
  r = await api(of.ctx, 'GET', '/api/parent/feedback'); obs('complaints OFF: GET feedback', String(r.s));
  r = await api(of.ctx, 'GET', '/api/parent/children'); const oc = r.j?.children?.[0]; const od = oc && (await api(of.ctx, 'GET', `/api/parent/children?studentId=${oc.id}`)).j;
  chk(!od || (!od.challans.length && !od.examMarks.length), 'fees/exams modules OFF: API withholds challans and marks', `challans=${od?.challans?.length} marks=${od?.examMarks?.length} tests=${od?.tests?.length} diary=${od?.diary?.length} online=${od?.onlineClasses?.length}`);
  r = await api(of.ctx, 'GET', '/api/admin/ptms'); obs('ptm OFF: parent GET /api/admin/ptms', `${r.s} n=${r.j?.ptms?.length}`);
  const np = await login(F.P.slug, F.U.pNoPortal.email); r = await api(np.ctx, 'GET', '/api/parent/children'); obs('portal OFF: API still serves?', `${r.s} children=${r.j?.children?.length}`);
  await np.p.goto(L.APP + '/parent', { waitUntil: 'networkidle' }); await np.p.waitForTimeout(600); obs('portal OFF page', (await np.p.locator('#content').innerText()).replace(/\n+/g, ' | ').slice(0, 300));
  // ---- inactive + forced
  const bad = await b.newContext(); const bp = await bad.newPage(); await bp.goto(`${L.APP}/${slug}/login`); await bp.fill('input[type=email]', F.U.pInactive.email); await bp.fill('input[type=password]', F.password); await bp.getByRole('button', { name: /sign in/i }).click(); await bp.waitForTimeout(2500);
  obs('inactive parent login', `${new URL(bp.url()).pathname} msg=${(await bp.locator('.login-error, [role=alert], .form-error, .err').allInnerTexts().catch(() => [])).join('|').slice(0, 160) || (await bp.locator('body').innerText()).match(/(invalid|inactive|disabled|not allowed|deactivated)[^\n]*/i)?.[0]}`);
  await bp.fill('input[type=password]', 'wrong-password-1'); await bp.getByRole('button', { name: /sign in/i }).click(); await bp.waitForTimeout(1500); const m1 = (await bp.locator('body').innerText()).match(/(invalid|incorrect|wrong|not match)[^\n]*/i)?.[0];
  await bp.fill('input[type=email]', 'qa-test-pa-nobody@ilmchain.test'); await bp.getByRole('button', { name: /sign in/i }).click(); await bp.waitForTimeout(1500); const m2 = (await bp.locator('body').innerText()).match(/(invalid|incorrect|wrong|not match)[^\n]*/i)?.[0];
  chk(m1 === m2, 'wrong password and unknown email show the same message', `${m1} | ${m2}`);
  const fc = await b.newContext(); const fp = await fc.newPage(); const errs = []; fp.on('response', x => { if (x.status() >= 400) errs.push(`${x.status()} ${x.url().replace(L.APP, '')}`); }); fp.on('console', m => { if (m.type() === 'error') errs.push('console ' + m.text().slice(0, 100)); });
  await fp.goto(`${L.APP}/${slug}/login`); await fp.fill('input[type=email]', F.U.pForced.email); await fp.fill('input[type=password]', F.password); await fp.getByRole('button', { name: /sign in/i }).click(); await fp.waitForURL(/settings/, { timeout: 15000 }).catch(() => {}); await fp.waitForTimeout(2500);
  chk(/forcePasswordChange=1/.test(fp.url()), 'forced parent lands on settings?forcePasswordChange=1', fp.url().replace(L.APP, ''));
  chk(errs.length === 0, 'forced parent: no 4xx / console errors on the change-password page', errs.join(' ; '));
  await fp.goto(L.APP + '/parent/fees', { waitUntil: 'domcontentloaded' }); await fp.waitForTimeout(800); chk(/settings/.test(fp.url()), 'forced parent cannot reach /parent/fees by URL', fp.url().replace(L.APP, ''));
  r = await api(fc, 'GET', '/api/parent/children'); chk(r.s === 403, 'forced parent API 403', String(r.s));
  console.log(`SUMMARY pa-sec pass=${pass} finding=${fail}`);
  await b.close();
})().catch(e => { console.error('SEC FAIL', e.stack); process.exit(1); });
