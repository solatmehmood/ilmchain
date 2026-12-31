// Security and limits on staging: signed out, wrong role, other campus, other school, full section, section delete,
// feature unticked (School C, restored) and password change (changed back).
const { L, logins, wait } = require('./common.cjs'); const g = L.guard('d5-security'); const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const open = async (key, slug = 'crescent-model') => { const c = await L.newContext(b); if (key === 'SA') await L.uiLogin(c, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD); else if (key) await L.uiLogin(c, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); else await (await c.newPage()).goto(g.app + '/login'); return c; };
  const prof = async key => (await s.from('profiles').select('id,school_id,campus_id').eq('email', u[key + '_EMAIL']).single()).data;
  const A1 = await prof('A_ADMIN1'); const C = (await s.from('schools').select('id,features').eq('slug', 'riverside-academy').single()).data;
  const check = async (ctx, who, method, url, want, body) => { const r = await L.api(ctx, method, url, body); out(want.includes(r.status), 'd5-' + who, `${method} ${url.split('?')[0]}: ${r.status} ${r.json?.error || ''}`); return r; };

  const none = await open(null);
  for (const url of ['/api/super-admin/schools', '/api/executive/overview', '/api/admin/students', '/api/accountant/challans', '/api/teacher/attendance', '/api/parent/children']) await check(none, 'signed-out', 'GET', url, [401]);
  const te = await open('A1_T1'), pa = await open('A1_P1');
  const mine = await check(te, 'teacher-own-class', 'GET', '/api/admin/students', [200]); const classes = [...new Set((mine.json?.students || mine.json?.data?.students || []).map(x => x.class_name))]; out(classes.length === 1, 'd5-teacher-own-class', `classes returned: ${classes.join(', ')}`);
  await check(pa, 'wrong-role-parent', 'GET', '/api/admin/students', [403]);
  for (const url of ['/api/super-admin/schools', '/api/executive/overview', '/api/accountant/challans']) { await check(te, 'wrong-role-teacher', 'GET', url, [403]); await check(pa, 'wrong-role-parent', 'GET', url, [403]); }

  const kid = (await s.from('students').select('*').eq('campus_id', A1.campus_id).eq('is_active', true).eq('full_name', 'Ahmad Khan').single()).data;
  const due = (await s.from('fee_challans').select('id').eq('campus_id', A1.campus_id).neq('status', 'Paid').limit(1).single()).data;
  const edit = { id: kid.id, full_name: kid.full_name + ' X', class_name: kid.class_name, guardian_name: kid.guardian_name };
  const pay = { challan_id: due.id, amount_pkr: 100, method: 'Cash' };
  for (const [who, admin, acct, slug] of [['other-campus', 'A_ADMIN2', 'A_ACCT2', 'crescent-model'], ['other-school', 'B_ADMIN1', 'B_ACCT1', 'margalla-heights']]) {
    await check(await open(admin, slug), who, 'PATCH', '/api/admin/students', [403, 404], edit);
    await check(await open(acct, slug), who, 'POST', '/api/accountant/payments', [403, 404], pay);
  }
  out((await s.from('students').select('full_name').eq('id', kid.id).single()).data.full_name === kid.full_name, 'd5-other-school', 'student name unchanged');
  const bCamp = (await s.from('campuses').select('id,name').eq('school_id', (await prof('B_ADMIN1')).school_id).single()).data;
  await check(await open('A_OWNER'), 'other-school-owner', 'PATCH', '/api/executive/campuses', [403, 404], { campusId: bCamp.id, name: 'Changed' });

  const ca = await open('C_ADMIN1', 'riverside-academy'); const cAdmin = await prof('C_ADMIN1');
  const sec = (await s.from('classes_sections').select('*').eq('campus_id', cAdmin.campus_id)).data; const roll = (await s.from('students').select('class_name').eq('campus_id', cAdmin.campus_id).eq('is_active', true)).data;
  const full = sec.find(x => roll.some(r => r.class_name === `${x.grade}-${x.section}`)); const label = `${full.grade}-${full.section}`; const n = roll.filter(r => r.class_name === label).length;
  await check(ca, 'delete-section', 'DELETE', `/api/admin/classes?id=${full.id}`, [409]);
  try {
    await check(ca, 'capacity', 'PATCH', '/api/admin/classes', [200], { class_id: full.id, capacity: n });
    await check(ca, 'capacity', 'POST', '/api/admin/students', [409], { full_name: 'Hassan Javed', class_name: label, guardian_name: 'Javed Akhtar', guardian_phone: '+92 301 5550199' });
  } finally { await check(ca, 'capacity-restored', 'PATCH', '/api/admin/classes', [200], { class_id: full.id, capacity: full.capacity }); }

  const sa = await open('SA'); const cp = await open('C1_P1', 'riverside-academy');
  try {
    await check(sa, 'feature-off', 'PATCH', `/api/super-admin/schools/${C.id}`, [200], { features: { complaints: false } });
    await wait(3000);
    await check(await open('C_ADMIN1', 'riverside-academy'), 'feature-off', 'PATCH', '/api/executive/issues', [403], { id: C.id, status: 'Open' });
    const page = await cp.newPage(); await page.goto(g.app + '/parent', { waitUntil: 'networkidle' }); await wait(4000);
    await page.goto(g.app + '/parent/complaints', { waitUntil: 'networkidle' }); await wait(4000);
    out(/Is Turned Off/.test(await page.locator('#content').innerText()), 'd5-feature-off', 'parent complaints page shows turned off');
  } finally { await check(sa, 'feature-restored', 'PATCH', `/api/super-admin/schools/${C.id}`, [200], { features: { complaints: C.features?.complaints !== false } }); }

  const old = u.C1_P2_PW, next = 'Aa1-' + require('crypto').randomBytes(9).toString('hex');
  const p2 = await open('C1_P2', 'riverside-academy');
  await check(p2, 'password', 'POST', '/api/auth/password', [400], { currentPassword: 'Wrong-pass-123', newPassword: next });
  await check(p2, 'password', 'POST', '/api/auth/password', [400], { currentPassword: old, newPassword: 'short' });
  await check(p2, 'password', 'POST', '/api/auth/password', [200], { currentPassword: old, newPassword: next });
  try {
    const anon = L.anonClient(); const oldIn = await anon.auth.signInWithPassword({ email: u.C1_P2_EMAIL, password: old }); const newIn = await anon.auth.signInWithPassword({ email: u.C1_P2_EMAIL, password: next });
    out(!!oldIn.error && !newIn.error, 'd5-password', `old refused ${!!oldIn.error}, new accepted ${!newIn.error}`);
  } finally { const back = await open(null); await L.uiLogin(back, '/riverside-academy/login', u.C1_P2_EMAIL, next); await check(back, 'password-restored', 'POST', '/api/auth/password', [200], { currentPassword: next, newPassword: old }); }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
