// On the disposable school green-valley: writes with every module switched off, and Super Admin lock / unlock with fresh and open sessions.
require('./run5/common.cjs'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('followups'); const S = L.serviceClient();
const slug = 'green-valley', Z = '00000000-0000-0000-0000-000000000000', wait = ms => new Promise(z => setTimeout(z, ms));
const short = r => `${r.status} ${r.json?.error || ''}`;
(async () => {
  const b = await L.launch(); const ctx = {};
  for (const [k, tag] of [['owner', 'D_OWNER'], ['admin', 'D_ADMIN1'], ['accountant', 'D_ACCT1'], ['teacher', 'D1_T1'], ['parent', 'D1_P1']]) ctx[k] = await U.session(b, slug, tag);
  const school = (await S.from('schools').select('id,features,status').eq('slug', slug).single()).data;
  const kid = (await S.from('students').select('id').eq('school_id', school.id).eq('full_name', 'Ahmad Khan').single()).data;
  try {
    await S.from('schools').update({ features: Object.fromEntries(Object.keys(school.features).map(k => [k, k === 'students'])) }).eq('id', school.id); await wait(20000);
    for (const [p, key] of [['attendance', 'attendance'], ['diary', 'diary'], ['online-classes', 'onlineClasses'], ['tests', 'tests'], ['exam-marks', 'marks']]) {
      const r = await L.api(ctx.teacher, 'GET', '/api/teacher/' + p); const n = r.json?.[key]?.length; L.log(r.status === 200 && n === 0 ? 'PASS' : 'FAIL', 'module-off-read', `teacher GET ${p}: ${r.status}, ${n} rows`);
    }
    for (const [k, m, p, body] of [
      ['admin', 'DELETE', `/api/admin/syllabus?id=${Z}`], ['admin', 'DELETE', `/api/admin/timetable?kind=slot&id=${Z}`], ['admin', 'DELETE', `/api/admin/class-subjects?id=${Z}`],
      ['teacher', 'DELETE', `/api/teacher/syllabus-progress?topicId=${Z}`], ['teacher', 'POST', '/api/teacher/student-feedback', { studentId: kid.id, type: 'Appreciation', area: 'Behaviour', note: 'Module switched off check' }],
      ['admin', 'POST', '/api/admin/tests', {}], ['teacher', 'POST', '/api/teacher/tests', {}], ['teacher', 'POST', '/api/teacher/diary', {}], ['teacher', 'POST', '/api/teacher/attendance', {}],
      ['admin', 'PUT', '/api/admin/ptms', {}], ['admin', 'POST', '/api/admin/expenses-assets', {}], ['accountant', 'POST', '/api/accountant/challans', {}], ['parent', 'POST', '/api/parent/feedback', {}],
    ]) { const r = await L.api(ctx[k], m, p, body); L.log(r.status === 403 ? 'PASS' : 'FAIL', 'module-off-write', `${k} ${m} ${p.split('?')[0]}: ${short(r)}`); }
  } finally { await S.from('schools').update({ features: school.features }).eq('id', school.id); await wait(20000); }

  const sa = await L.newContext(b); await L.uiLogin(sa, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  const urls = { owner: '/api/executive/overview', admin: '/api/admin/students', accountant: '/api/accountant/challans', teacher: '/api/teacher/attendance', parent: '/api/parent/children' };
  const sp = `/api/super-admin/schools/${school.id}`;
  try {
    let r = await L.api(sa, 'PATCH', sp, { status: 'Locked' }); L.log('INFO', 'lock', `lock: ${short(r)}`); await wait(20000);
    for (const [k, u] of Object.entries(urls)) { const a = await L.api(ctx[k], 'GET', u); const f = await L.api(await L.newContext(b), 'POST', '/api/auth/password', {});
      let signedIn = false; try { const c = await U.session(b, slug, { owner: 'D_OWNER', admin: 'D_ADMIN1', accountant: 'D_ACCT1', teacher: 'D1_T1', parent: 'D1_P1' }[k]); signedIn = (await L.api(c, 'GET', u)).status === 200; } catch { /* refused */ }
      L.log([401, 403].includes(a.status) && !signedIn && f.status !== 200 ? 'PASS' : 'FAIL', 'lock', `${k}: open session ${a.status}, new sign-in ${signedIn ? 'WORKS' : 'refused'}`); }
  } finally { const r = await L.api(sa, 'PATCH', sp, { status: 'Active' }); L.log('INFO', 'lock', `unlock: ${short(r)}`); await wait(20000); }
  for (const [k, tag] of [['admin', 'D_ADMIN1'], ['parent', 'D1_P1']]) { const c = await U.session(b, slug, tag); const a = await L.api(c, 'GET', urls[k]); L.log(a.status === 200 ? 'PASS' : 'FAIL', 'lock', `${k} after unlock: ${a.status}`); }
  L.log('INFO', 'followups', JSON.stringify((await S.from('schools').select('status,next_invoice_date').eq('id', school.id).single()).data));
  await b.close();
})().catch(e => { console.error(e.message.split('\n')[0]); process.exit(1); });
