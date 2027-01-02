// Promotion, Start New Year, alumni, feature off/on and school delete/restore through the real API on the disposable school (D_* logins).
require('./run5/common.cjs'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('lifecycle-e2e'); const S = L.serviceClient();
const slug = 'green-valley'; const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'lifecycle', m);
const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
const short = r => `${r.status} ${r.json?.error || ''}`;
(async () => {
  const b = await L.launch(); const ctx = {};
  for (const [k, tag] of [['admin', 'D_ADMIN1'], ['teacher', 'D1_T1'], ['parent', 'D1_P1'], ['owner', 'D_OWNER']]) ctx[k] = await U.session(b, slug, tag);
  const sa = await L.newContext(b); await L.uiLogin(sa, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  const school = (await S.from('schools').select('id,features').eq('slug', slug).single()).data;
  const sp = `/api/super-admin/schools/${school.id}`;

  // feature off then on
  let r = await L.api(sa, 'PATCH', sp, { features: { diary: false } }); await new Promise(z => setTimeout(z, 20000));
  const off = [await L.api(ctx.parent, 'GET', '/api/teacher/diary'), await L.api(ctx.teacher, 'GET', '/api/teacher/diary')];
  out(r.status === 200 && off.every(x => x.status === 403), `diary off: ${short(r)}; diary API parent ${off[0].status}, teacher ${off[1].status}`);
  r = await L.api(sa, 'PATCH', sp, { features: { diary: true } }); await new Promise(z => setTimeout(z, 20000));
  const on = await L.api(ctx.teacher, 'GET', '/api/teacher/diary'); out(on.status === 200, `diary on again: teacher ${on.status}`);

  // promotion: one passes out, the rest are promoted
  const kids = (await S.from('students').select('id,full_name').eq('school_id', school.id).order('full_name')).data;
  r = await L.api(ctx.teacher, 'POST', '/api/promotion', { action: 'recommend', recommendation: 'promote', items: kids.map(k => ({ student_id: k.id, note: '' })) });
  out(r.status === 200, `teacher recommends ${kids.length}: ${short(r)}`);
  const gone = kids.find(k => k.full_name !== 'Ahmad Khan');
  const items = kids.map(k => ({ student_id: k.id, action: k.id === gone.id ? 'pass_out' : 'repeat', to_class: null }));
  const startBody = { action: 'start_year', name: '2027–28', start_date: '2027-04-01', end_date: '2028-03-31' };
  r = await L.api(ctx.admin, 'POST', '/api/promotion', startBody); out(r.status >= 400 && r.status < 500, `start year before the campus confirms: ${short(r)}`);
  r = await L.api(ctx.admin, 'POST', '/api/promotion', { action: 'submit', items }); out(r.status === 200, `admin confirms campus plan: ${short(r)}`);
  r = await L.api(ctx.owner, 'POST', '/api/promotion', startBody); out(r.status === 403, `owner cannot start the year: ${short(r)}`);
  r = await L.api(ctx.admin, 'POST', '/api/promotion', startBody); out(r.status === 200, `start new year: ${short(r)}`);
  const al = await L.api(ctx.admin, 'GET', '/api/alumni'); out(al.status === 200 && JSON.stringify(al.json).includes(gone.full_name), `alumni lists ${gone.full_name}: ${al.status}`);
  const oa = await L.api(ctx.owner, 'GET', '/api/alumni'); out(oa.status === 200 && JSON.stringify(oa.json).includes(gone.full_name), `owner alumni: ${oa.status}`);
  const moved = (await S.from('students').select('full_name,class_name,is_active').eq('school_id', school.id).order('full_name')).data;
  L.log('INFO', 'lifecycle', `students after: ${moved.map(m => `${m.full_name} ${m.class_name}${m.is_active ? '' : ' (inactive)'}`).join('; ')}`);
  const pk = await L.api(ctx.parent, 'GET', '/api/parent/children'); out(pk.status === 200 && (pk.json?.children || []).length > 0, `parent still sees the child: ${pk.status}`);
  // what happens to work dated today, before the new session begins
  const att = await L.api(ctx.teacher, 'GET', `/api/teacher/attendance?date=${today}`);
  const ov = await L.api(ctx.owner, 'GET', '/api/executive/overview'); const c = ov.json?.campusStats?.[0];
  L.log('INFO', 'lifecycle', `after new year on ${today}: teacher attendance ${att.status} ${JSON.stringify(att.json).slice(0, 200)}; owner students ${c?.studentsCount}, attendance ${c?.attendancePct}, billed ${c?.billedPKR}, overdue ${c?.overduePKR}`);

  // delete and restore
  r = await L.api(sa, 'DELETE', sp, { reason: 'Test of delete and restore', confirmName: 'Green Valley Public School' }); await new Promise(z => setTimeout(z, 20000));
  const dead = await L.api(ctx.admin, 'GET', '/api/admin/students'); out(r.status === 200 && [401, 403].includes(dead.status), `delete: ${short(r)}; admin API ${dead.status}`);
  r = await L.api(sa, 'POST', sp, { action: 'restore' }); await new Promise(z => setTimeout(z, 20000));
  const back = await U.session(b, slug, 'D_ADMIN1'); const s2 = await L.api(back, 'GET', '/api/admin/students'); out(r.status === 200 && s2.status === 200, `restore: ${short(r)}; admin signs in again, students ${s2.status}`);
  await b.close();
})().catch(e => { out(false, e.message.split('\n')[0]); process.exit(1); });
