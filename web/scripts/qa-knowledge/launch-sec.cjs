// Security matrix on the launch school (Supabase mode, local). Role x route, privilege escalation, cross-tenant IDOR, payment concurrency. Creates a foreign QA school 'qa-alnoor-b'.
const fs = require('fs'), path = require('path'); const L = require('./sa-lib.cjs'); const { sb } = L; const { chromium } = require(L.PW);
const S = JSON.parse(fs.readFileSync('/tmp/qa-launch/seed.json', 'utf8')); const APP = L.APP;
const must = (r, w) => { if (r.error) throw new Error(w + ': ' + r.error.message); return r.data; };
async function login(b, slug, email, pw = L.TP) { const c = await b.newContext(), p = await c.newPage(); await p.goto(APP + `/${slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(200); if ((await p.inputValue('input[type=email]')) === email) break; }
  await p.fill('input[type=password]', pw); await p.keyboard.press('Enter'); await p.waitForURL(u => !new URL(u).pathname.endsWith('/login'), { timeout: 30000 }); await p.close(); return c; }
const call = async (c, m, u, body) => { const r = await c.request.fetch(APP + u, { method: m, headers: body ? { 'Content-Type': 'application/json' } : undefined, data: body ? JSON.stringify(body) : undefined }); return { s: r.status(), t: (await r.text()).slice(0, 300) }; };
let pass = 0, fail = 0; const F = []; const chk = (name, ok, det = '') => { ok ? pass++ : (fail++, F.push(name + ' :: ' + det)); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : det); };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  // foreign school B
  const sB = must(await sb.from('schools').insert({ name: 'QA-Test Foreign School B', slug: 'qa-alnoor-b', city: 'Karachi', country: 'Pakistan', principal_email: 'qa-test-b@ilmchain.test', plan: 'Growth', status: 'Active', student_limit: 100, monthly_fee_pkr: 1000, enabled_roles: { group: true, admin: true, teacher: true, accountant: true, parent: true }, features: { students: true, attendance: true, fees: true, expenses: true, ptm: true, complaints: true, guides: true, online: true, diary: true, testsched: true, testreports: true, exams: true, siblings: true, campuses: true } }).select('id').single(), 'B');
  const sesB = must(await sb.from('academic_sessions').insert({ school_id: sB.id, name: '2026–27', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true }).select('id').single(), 'sesB');
  const cB = must(await sb.from('campuses').insert({ school_id: sB.id, slug: 'campus-1', name: 'QA-Test B Campus', city: 'Karachi' }).select('id').single(), 'cB'); await sb.from('discount_rules').insert({ school_id: sB.id, campus_id: cB.id });
  const mk = async (role, email) => { const d = must(await sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true, user_metadata: { full_name: 'QA-Test B ' + role, role } }), email); must(await sb.from('profiles').insert({ id: d.user.id, school_id: sB.id, campus_id: cB.id, role, full_name: 'QA-Test B ' + role, email, title: role, must_change_password: false, is_active: true }), 'prof'); return d.user.id; };
  await mk('admin', 'qa-test-alnoor-b-admin@ilmchain.test'); await mk('accountant', 'qa-test-alnoor-b-acct@ilmchain.test');
  const A = {}; for (const [k, slug] of [['owner', 'qa-alnoor'], ['admin1', 'qa-alnoor'], ['admin2', 'qa-alnoor'], ['acct1', 'qa-alnoor'], ['acct2', 'qa-alnoor'], ['t_0_4_A', 'qa-alnoor'], ['parent1', 'qa-alnoor'], ['parent4', 'qa-alnoor']]) A[k] = await login(b, slug, S.U[k].email);
  const bAdmin = await login(b, 'qa-alnoor-b', 'qa-test-alnoor-b-admin@ilmchain.test'), bAcct = await login(b, 'qa-alnoor-b', 'qa-test-alnoor-b-acct@ilmchain.test');
  const anon = await b.newContext();
  // 1 anonymous
  const GETS = ['/api/admin/students', '/api/accountant/challans', '/api/accountant/payments', '/api/executive/overview', '/api/parent/children', '/api/teacher/attendance', '/api/teacher/exam-marks', '/api/executive/staff', '/api/super-admin/schools', '/api/admin/expenses-assets', '/api/accountant/payroll', '/api/executive/issues'];
  for (const u of GETS) { const r = await call(anon, 'GET', u); chk('anon ' + u, r.s === 401, r.s + ' ' + r.t.slice(0, 80)); }
  // 2 role x route (GET): expected allow table
  const ALLOW = { '/api/admin/students': ['admin1', 'acct1', 'owner'], '/api/accountant/challans': ['acct1', 'admin1', 'parent1'], '/api/executive/overview': ['owner'], '/api/executive/staff': ['owner'], '/api/super-admin/schools': [], '/api/accountant/payroll': ['acct1', 'admin1'], '/api/parent/children': ['parent1', 'parent4'], '/api/executive/issues': ['owner', 'admin1'] };
  for (const [u, ok] of Object.entries(ALLOW)) for (const k of Object.keys(A)) { const r = await call(A[k], 'GET', u); const allowed = ok.includes(k); if (allowed) chk(`${k} GET ${u} not 5xx`, r.s < 500, r.s + ''); else chk(`${k} blocked ${u}`, [401, 403].includes(r.s) || (k !== 'parent1' && r.s === 404) , r.s + ' ' + r.t.slice(0, 80)); }
  // 3 privilege escalation
  const ch = must(await sb.from('fee_challans').select('id,campus_id,paid_pkr').eq('school_id', S.school).eq('billing_month', '2026-12').eq('campus_id', S.CAMP[0]).limit(1), 'ch')[0];
  chk('parent cannot POST payment', [401, 403].includes((await call(A.parent1, 'POST', '/api/accountant/payments', { challan_id: ch.id, amount_pkr: 100, method: 'Cash' })).s));
  chk('teacher cannot POST payment', [401, 403].includes((await call(A.t_0_4_A, 'POST', '/api/accountant/payments', { challan_id: ch.id, amount_pkr: 100, method: 'Cash' })).s));
  chk('admin cannot POST super-admin school', [401, 403].includes((await call(A.admin1, 'POST', '/api/super-admin/schools', { name: 'x' })).s));
  chk('teacher cannot POST student', [401, 403].includes((await call(A.t_0_4_A, 'POST', '/api/admin/students', { full_name: 'QA-Test x' })).s));
  chk('accountant cannot POST notice', [401, 403].includes((await call(A.acct1, 'POST', '/api/executive/notices', { kind: 'Notice', title: 'x', body: 'y', audience: 'All' })).s));
  // 4 cross-tenant IDOR: B users use A ids
  const a1 = must(await sb.from('students').select('id').eq('school_id', S.school).limit(1), 's')[0].id;
  const r1 = await call(bAcct, 'POST', '/api/accountant/payments', { challan_id: ch.id, amount_pkr: 100, method: 'Cash' }); chk('B accountant pays A challan blocked', [403, 404].includes(r1.s), r1.s + r1.t);
  const lst = await call(bAdmin, 'GET', '/api/admin/students'); chk('B admin sees none of A students', !lst.t.includes(a1) && !/"students":\[\{/.test(lst.t.replace(/\s/g, '')) || lst.s !== 200, lst.t.slice(0, 120));
  const r3 = await call(bAdmin, 'POST', '/api/teacher/attendance', { att_date: S.today, entries: [{ student_id: a1, status: 'Absent' }] }); chk('B admin marks A student attendance blocked', r3.s >= 400, r3.s + r3.t);
  const t1 = must(await sb.from('tests').select('id').eq('school_id', S.school).limit(1), 't')[0].id; const r4 = await call(bAdmin, 'PATCH', '/api/teacher/tests', { id: t1, status: 'Completed' }); chk('B admin PATCH A test blocked', [403, 404].includes(r4.s), r4.s + r4.t);
  const r5 = await call(bAdmin, 'PATCH', '/api/accountant/challans', { id: ch.id, fine_pkr: 99999 }); chk('B admin PATCH A challan blocked', r5.s >= 400, r5.s + r5.t);
  const r6 = await call(A.admin1, 'PATCH', '/api/accountant/challans', { id: must(await sb.from('fee_challans').select('id').eq('school_id', S.school).eq('campus_id', S.CAMP[1]).limit(1), 'x')[0].id, fine_pkr: 99999 }); chk('campus1 admin PATCH campus2 challan blocked', r6.s >= 400, r6.s + r6.t);
  const r7 = await call(A.acct1, 'GET', '/api/accountant/challans'); chk('campus1 accountant sees only campus1 challans', !r7.t.includes(S.CAMP[1]) && r7.s === 200, '');
  // body tampering
  const r8 = await call(A.admin1, 'POST', '/api/admin/students', { full_name: 'QA-Test Tamper', school_id: sB.id, campus_id: cB.id, class_name: 'Class One-A' }); const inB = (await sb.from('students').select('id').eq('school_id', sB.id)).data.length; chk('body school_id tamper ignored', inB === 0, 'rows in B: ' + inB + ' status ' + r8.s);
  // 5 payment concurrency: 5 parallel payments each 70% of net on a fresh unpaid challan
  const fresh = must(await sb.from('fee_challans').select('id,tuition_pkr,activity_pkr,computer_pkr,fine_pkr,discount_amount_pkr,paid_pkr,due_date').eq('school_id', S.school).eq('campus_id', S.CAMP[0]).eq('billing_month', '2026-12').eq('paid_pkr', 0).limit(1), 'f')[0];
  const net = fresh.tuition_pkr + fresh.activity_pkr + fresh.computer_pkr + (fresh.fine_pkr || 0) - (fresh.discount_amount_pkr || 0); const amt = Math.round(net * 0.7);
  const rs = await Promise.all(Array.from({ length: 5 }, () => call(A.acct1, 'POST', '/api/accountant/payments', { challan_id: fresh.id, amount_pkr: amt, method: 'Cash' }))); const after = (await sb.from('fee_challans').select('paid_pkr,fine_pkr,status').eq('id', fresh.id).single()).data;
  console.log('concurrency statuses', rs.map(r => r.s).join(','), 'paid', after.paid_pkr, 'net', net, after.status); chk('concurrent payments never overpay', after.paid_pkr <= net + (after.fine_pkr || 0), JSON.stringify(after)); chk('concurrent payments: no 5xx', rs.every(r => r.s < 500), rs.map(r => r.s).join(','));
  // 6 login brute force
  const lp = await b.newContext(); const pg = await lp.newPage(); await pg.goto(APP + '/qa-alnoor/login', { waitUntil: 'networkidle' }); let msgs = new Set();
  for (let i = 0; i < 8; i++) { await pg.fill('input[type=email]', S.U.admin1.email); await pg.fill('input[type=password]', 'wrong-pass-' + i); await pg.keyboard.press('Enter'); await pg.waitForTimeout(900); msgs.add((await pg.locator('.login-error, [role=alert], .err, .form-error').first().textContent({ timeout: 1500 }).catch(() => 'NO-MSG')).trim().slice(0, 100)); }
  console.log('login failure messages:', [...msgs]);
  const unk = await pg.evaluate(async () => 1); await b.close();
  // cleanup B
  await sb.from('schools').delete().eq('id', sB.id); for (const e of ['qa-test-alnoor-b-admin@ilmchain.test', 'qa-test-alnoor-b-acct@ilmchain.test']) { const u = (await sb.from('profiles').select('id').eq('email', e)).data[0]; if (u) await sb.auth.admin.deleteUser(u.id); }
  console.log(`SEC SUMMARY pass=${pass} fail=${fail}`); F.forEach(f => console.log('FAILED:', f));
})().catch(e => { console.error('SEC CRASH', e.message); process.exit(1); });
