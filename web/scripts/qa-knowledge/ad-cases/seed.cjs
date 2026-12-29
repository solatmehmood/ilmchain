// School Admin QA run 2 seed: one realistic school (two campuses) plus a small second school for isolation. LOCAL DB ONLY (sa-lib guard).
// Base (tenant, users, classes, students, fee structures) = service-client inserts. Money + attendance = REAL role APIs through logged-in sessions.
// Usage: APP_URL=http://127.0.0.1:3012 SA_OUT=<dir> node scripts/qa-knowledge/ad-cases/seed.cjs   -> /tmp/qa-launch/seed.json (ids + expected figures for reconcile)
const fs = require('fs'), path = require('path');
const L = require('../sa-lib.cjs'); const { sb } = L;
const { chromium } = require(L.PW);
const must = (r, w) => { if (r.error) throw new Error(w + ': ' + r.error.message); return r.data; };
const pad = n => String(n).padStart(2, '0');
let seed = 20261218; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; const pick = a => a[Math.floor(rnd() * a.length)];
const FIRST_M = ['Ahmed', 'Ali', 'Hamza', 'Usman', 'Bilal', 'Hassan', 'Zain', 'Abdullah', 'Faisal', 'Omar', 'Saad', 'Talha', 'Daniyal', 'Huzaifa', 'Arham', 'Rayyan'];
const FIRST_F = ['Ayesha', 'Fatima', 'Zainab', 'Maryam', 'Hira', 'Sana', 'Areeba', 'Noor', 'Iqra', 'Laiba', 'Amna', 'Eman', 'Mahnoor', 'Hoorain', 'Alina', 'Rida'];
const LAST = ['Khan', 'Malik', 'Butt', 'Sheikh', 'Chaudhry', 'Qureshi', 'Siddiqui', 'Raza', 'Ansari', 'Mirza', 'Bhatti', 'Awan', 'Javed', 'Iqbal', 'Hussain', 'Rana'];
const FATHER = ['Muhammad', 'Tariq', 'Imran', 'Khalid', 'Shahid', 'Nadeem', 'Asif', 'Kamran', 'Rashid', 'Naveed', 'Zahid', 'Aamir'];
const GRADES = ['Class One', 'Class Two', 'Class Three', 'Class Four', 'Class Five', 'Class Six', 'Class Seven', 'Class Eight'];
const FEATURES = { campuses: true, students: true, attendance: true, fees: true, expenses: true, ptm: true, complaints: true, guides: true, online: true, diary: true, testsched: true, testreports: true, exams: true, siblings: true, timetable: true, syllabus: true, assistant: true };
const APP = L.APP, now = new Date();
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(now);
const OUT = L.OUT; fs.mkdirSync(OUT, { recursive: true });

async function login(browser, email) {
  const ctx = await browser.newContext(); const page = await ctx.newPage();
  await page.goto(APP + '/qa-citygrammar/login', { waitUntil: 'networkidle', timeout: 90000 });
  for (let i = 0; i < 8; i++) { await page.fill('input[type=email]', email); await page.waitForTimeout(200); if ((await page.inputValue('input[type=email]')) === email) break; }
  await page.fill('input[type=password]', L.TP); await page.keyboard.press('Enter');
  await page.waitForURL(u => !new URL(u).pathname.endsWith('/login'), { timeout: 30000 }); await page.close(); return ctx;
}
const api = async (ctx, method, p, body) => { const r = await ctx.request.fetch(APP + p, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, data: body ? JSON.stringify(body) : undefined }); return { status: r.status(), json: await r.json().catch(() => null) }; };
async function pool(items, n, fn) { let i = 0; const out = []; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; }
const isoDay = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(d);

(async () => {
  const t0 = Date.now();
  const s = must(await sb.from('schools').insert({ name: 'City Grammar School', slug: 'qa-citygrammar', city: 'Lahore', country: 'Pakistan', principal_email: 'qa-cg-office@ilmchain.test', plan: 'Growth', status: 'Active', student_limit: 1200, monthly_fee_pkr: 45000,
    enabled_roles: { group: true, admin: true, teacher: true, accountant: true, parent: true }, features: FEATURES }).select('id').single(), 'school');
  const ses = must(await sb.from('academic_sessions').insert({ school_id: s.id, name: '2026–27', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true }).select('id').single(), 'session');
  const CAMP = []; for (const [i, n] of ['Gulberg Campus', 'DHA Campus'].entries()) {
    const c = must(await sb.from('campuses').insert({ school_id: s.id, slug: `campus-${i + 1}`, name: n, city: 'Lahore', head_name: ['Mrs. Saima Tariq', 'Mr. Adeel Hashmi'][i], created_at: new Date(Date.now() - 100000 + i * 1000).toISOString() }).select('id').single(), 'campus');
    must(await sb.from('discount_rules').insert({ school_id: s.id, campus_id: c.id }), 'rules'); CAMP.push(c.id);
  }
  const U = {}; const mk = async (key, email, role, name, campus, extra = {}) => {
    const d = must(await sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true, user_metadata: { full_name: name, role } }), 'user ' + email);
    must(await sb.from('profiles').insert({ id: d.user.id, school_id: s.id, campus_id: campus, role, full_name: name, email, title: role, must_change_password: false, is_active: true, ...extra }), 'profile ' + email); U[key] = { id: d.user.id, email, name, campus };
  };
  await mk('owner', 'qa-cg-owner@ilmchain.test', 'group', 'Dr. Rashid Mehmood', null);
  await mk('admin1', 'qa-cg-admin1@ilmchain.test', 'admin', 'Saima Tariq', CAMP[0]);
  await mk('admin2', 'qa-cg-admin2@ilmchain.test', 'admin', 'Adeel Hashmi', CAMP[1]);
  await mk('acct1', 'qa-cg-acct1@ilmchain.test', 'accountant', 'Naveed Anjum', CAMP[0]);
  await mk('acct2', 'qa-cg-acct2@ilmchain.test', 'accountant', 'Sobia Nasir', CAMP[1]);
  // classes: Gulberg 8 grades x A,B ; DHA 8 grades x A
  const classes = [];
  for (const [ci, secs] of [[0, ['A', 'B']], [1, ['A']]]) for (const [gi, g] of GRADES.entries()) for (const sec of secs) {
    const cn = `${g}-${sec}`; const key = `t_${ci}_${gi}_${sec}`;
    if (sec === 'A' || ci === 0 && sec === 'B' && gi < 4) await mk(key, `qa-cg-${key.replace(/_/g, '')}@ilmchain.test`, 'teacher', `${pick(FIRST_F)} ${pick(LAST)}`, CAMP[ci]);
    classes.push({ ci, gi, g, sec, cn, teacher: U[key] ? U[key].id : null });
  }
  const cls = must(await sb.from('classes_sections').insert(classes.map(c => ({ school_id: s.id, campus_id: CAMP[c.ci], session_id: ses.id, grade: c.g, section: c.sec, room: `R-${c.gi + 1}${c.sec}`, capacity: 40, teacher_id: c.teacher }))).select('id,campus_id,grade,section'), 'classes');
  cls.forEach((r, i) => { classes[i].id = r.id; });
  must(await sb.from('fee_structures').insert(CAMP.flatMap((c, ci) => GRADES.map((g, gi) => ({ school_id: s.id, campus_id: c, session_id: ses.id, grade: g, tuition_pkr: 5500 + gi * 500 + ci * 1000, activity_pkr: 500, computer_pkr: gi >= 3 ? 400 : 0 })))), 'fees');
  // students
  const stu = []; let adm = 1000;
  for (const c of classes) {
    const n = c.ci === 0 ? 26 + Math.floor(rnd() * 8) : 24 + Math.floor(rnd() * 6);
    for (let r = 1; r <= n; r++) {
      const girl = rnd() < 0.48, last = pick(LAST), first = pick(girl ? FIRST_F : FIRST_M), fa = pick(FATHER);
      stu.push({ admission_no: `CGS-${++adm}`, school_id: s.id, campus_id: CAMP[c.ci], session_id: ses.id, class_id: c.id, class_name: c.cn, roll_no: r, full_name: `${first} ${last}`, guardian_name: `${fa} ${last}`,
        guardian_phone: `+92 3${pick(['00', '01', '12', '21', '33', '45'])} ${String(Math.floor(1000000 + rnd() * 8999999))}`, guardian_email: `qa-cg-guardian${adm}@ilmchain.test`, admitted_on: '2026-04-05' });
    }
  }
  const S = []; for (let i = 0; i < stu.length; i += 200) S.push(...must(await sb.from('students').insert(stu.slice(i, i + 200)).select('id,admission_no,campus_id,class_id,class_name,full_name'), 'students'));
  console.log('base ok', { students: S.length, classes: classes.length, users: Object.keys(U).length, sec: ((Date.now() - t0) / 1000).toFixed(1) });
  // parents: 12 families linked to students (3 with 2 siblings)
  const fam = []; for (let i = 0; i < 12; i++) {
    const kids = i < 3 ? [S[i * 40], S[i * 40 + 1]] : [S[i * 40 + 3]]; const st = stu.find(x => x.admission_no === kids[0].admission_no);
    await mk(`parent${i + 1}`, `qa-cg-parent${i + 1}@ilmchain.test`, 'parent', st.guardian_name, kids[0].campus_id);
    for (const k of kids) must(await sb.from('parent_students').insert({ parent_id: U[`parent${i + 1}`].id, student_id: k.id, school_id: s.id }), 'link');
    fam.push({ parent: `parent${i + 1}`, kids: kids.map(k => k.id) });
  }
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  // challans via accountant API (real): Oct, Nov, Dec
  const expected = { months: {} }; const A = [await login(browser, U.acct1.email), await login(browser, U.acct2.email)];
  const MON = [['2026-10', '2026-10-10'], ['2026-11', '2026-11-10'], ['2026-12', '2026-12-10']];
  for (const [m, due] of MON) for (const [i, ctx] of A.entries()) { const r = await api(ctx, 'POST', '/api/accountant/challans', { billing_month: m, due_date: due, class_name: 'all' }); console.log('challans', m, 'campus', i + 1, r.status, JSON.stringify(r.json).slice(0, 160)); }
  const ch = []; for (let from = 0; ; from += 1000) { const r = must(await sb.from('fee_challans').select('id,campus_id,student_id,billing_month,tuition_pkr,activity_pkr,computer_pkr,extra_charges,fine_pkr,discount_amount_pkr,paid_pkr,status').eq('school_id', s.id).range(from, from + 999), 'ch'); ch.push(...r); if (r.length < 1000) break; }
  console.log('challans in DB', ch.length, 'sample', JSON.stringify(ch[0]));
  fs.writeFileSync(path.join(OUT, 'seed.partial.json'), JSON.stringify({ school: s.id, session: ses.id, CAMP, U, fam, classes, students: S.length }, null, 1));
  // payments (real API): Oct 92% paid in full, 4% partial; Nov 70% full, 10% partial; Dec 35% full, 10% partial
  const rate = { '2026-10': [0.92, 0.04], '2026-11': [0.7, 0.1], '2026-12': [0.35, 0.1] }; const METH = ['Cash', 'Online (1Link)'];
  const ctxOf = cid => A[CAMP.indexOf(cid)]; const jobs = [];
  for (const c of ch) { const tot = c.tuition_pkr + c.activity_pkr + c.computer_pkr + (Array.isArray(c.extra_charges) ? c.extra_charges.reduce((a, x) => a + Number(x.amount_pkr ?? x.amount ?? 0), 0) : Number(c.extra_charges || 0)) + (c.fine_pkr || 0) - (c.discount_amount_pkr || 0); const [f, p] = rate[c.billing_month] || [0, 0]; const x = rnd();
    if (x < f) jobs.push({ c, amt: tot }); else if (x < f + p) jobs.push({ c, amt: Math.floor(tot / 2), plan: true }); }
  let okp = 0, bad = []; await pool(jobs, 8, async j => { const d = new Date(j.c.billing_month + '-10T12:00:00Z'); d.setUTCDate(d.getUTCDate() + Math.floor(rnd() * 10)); const pd = isoDay(d) > today ? today : isoDay(d);
    if (j.plan) must(await sb.from('fee_challans').update({ installments: [{ dueDate: j.c.billing_month + '-10' }, { dueDate: j.c.billing_month + '-25' }] }).eq('id', j.c.id), 'plan');
    const r = await api(ctxOf(j.c.campus_id), 'POST', '/api/accountant/payments', { challan_id: j.c.id, amount_pkr: j.amt, method: pick(METH), apply_late_fine: false }); if (r.status < 300) okp++; else bad.push([r.status, JSON.stringify(r.json).slice(0, 100)]); });
  console.log('payments', okp, '/', jobs.length, 'failures', bad.length, bad.slice(0, 3));
  // attendance (real teacher API): last 15 weekdays up to today, per class, class teacher session
  const days = []; for (let d = new Date(now); days.length < 15; d.setDate(d.getDate() - 1)) { const wd = d.getDay(); if (wd !== 0 && isoDay(d) <= today) days.push(isoDay(d)); }
  const byClass = {}; for (const st of S) (byClass[st.class_id] ||= []).push(st.id);
  const TC = {}; const cnt = { Present: 0, Late: 0, Absent: 0 }; let attCalls = 0, attBad = [];
  for (const c of classes) { if (!c.teacher) continue; const tk = Object.keys(U).find(k => U[k].id === c.teacher); TC[tk] ||= await login(browser, U[tk].email); }
  await pool(classes.filter(c => c.teacher), 6, async c => { const tk = Object.keys(U).find(k => U[k].id === c.teacher); for (const d of days) {
    const entries = byClass[c.id].map(id => { const x = rnd(); const status = x < 0.9 ? 'Present' : x < 0.95 ? 'Late' : 'Absent'; cnt[status]++; return { student_id: id, status }; });
    const r = await api(TC[tk], 'POST', '/api/teacher/attendance', { att_date: d, entries }); attCalls++; if (r.status >= 300) { attBad.push([d, r.status, JSON.stringify(r.json).slice(0, 120)]); } } });
  console.log('attendance calls', attCalls, 'failures', attBad.length, attBad.slice(0, 3), 'marks', cnt, 'days', days.length);
  await browser.close();
  // second school: used only to prove one school cannot reach another
  const o = must(await sb.from('schools').insert({ name: 'Sunrise Public School', slug: 'qa-sunrise', city: 'Lahore', country: 'Pakistan', principal_email: 'qa-sr-office@ilmchain.test', status: 'Active', monthly_fee_pkr: 20000, enabled_roles: { group: true, admin: true, teacher: true, accountant: true, parent: true }, features: FEATURES }).select('id').single(), 'other school');
  const oses = must(await sb.from('academic_sessions').insert({ school_id: o.id, name: '2026–27', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true }).select('id').single(), 'other session');
  const ocamp = must(await sb.from('campuses').insert({ school_id: o.id, slug: 'campus-1', name: 'Sunrise Campus', city: 'Lahore' }).select('id').single(), 'other campus').id;
  await mk('otherAdmin', 'qa-sr-admin@ilmchain.test', 'admin', 'Sunrise Admin', ocamp);
  must(await sb.from('profiles').update({ school_id: o.id }).eq('id', U.otherAdmin.id), 'move admin');
  const ocls = must(await sb.from('classes_sections').insert({ school_id: o.id, campus_id: ocamp, session_id: oses.id, grade: 'Class One', section: 'A' }).select('id').single(), 'other class');
  must(await sb.from('students').insert({ admission_no: 'SR-1', school_id: o.id, campus_id: ocamp, session_id: oses.id, class_id: ocls.id, class_name: 'Class One-A', roll_no: 1, full_name: 'Sunrise Student', guardian_name: 'Sunrise Parent' }), 'other student');
  fs.writeFileSync(path.join(OUT, 'seed.json'), JSON.stringify({ school: s.id, slug: 'qa-citygrammar', other: { school: o.id, campus: ocamp }, session: ses.id, CAMP, U, fam, classes, today, days, studentsTotal: S.length, challans: ch.length, payments: { ok: okp, total: jobs.length }, attendance: cnt, password: L.TP }, null, 1));
  console.log('SEED DONE', ((Date.now() - t0) / 1000).toFixed(0) + 's');
})().catch(e => { console.error('SEED FAIL', e.message); process.exit(1); });
