// Phase 1: throwaway schools for plan-limit tests (Starter 300 students/1 campus; Growth 2 campuses). Real SA create API + owner/admin real flows.
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs'); L.guard('p1-cap-setup'); const U = require('./users.cjs'); const svc = L.serviceClient();
const S = [{ slug: 'stg-cap-starter', name: 'QA-STG Cap Test Starter', plan: 'Starter', stu: 300 }, { slug: 'stg-cap-growth', name: 'QA-STG Cap Test Growth', plan: 'Growth', stu: 100 }];
(async () => {
  const b = await L.launch(); const sa = await L.newContext(b); await L.uiLogin(sa, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  for (const s of S) {
    let sch = (await svc.from('schools').select('id,campuses(id)').eq('slug', s.slug).maybeSingle()).data; let tp;
    if (!sch) { const r = await L.api(sa, 'POST', '/api/super-admin/schools', { name: s.name, slug: s.slug, city: 'Lahore', plan: s.plan, status: 'Active', principalEmail: L.plus(s.slug + '-owner'), campusCount: 1, studentLimit: s.stu, expectedStudents: s.stu });
      L.log(r.status === 201 ? 'PASS' : 'FAIL', 'cap-create-' + s.slug, `status ${r.status} keys ${Object.keys(r.json || {}).join(',')}`); tp = r.json?.onboarding?.tempPassword ?? r.json?.credentials?.tempPassword ?? r.json?.tempPassword;
      sch = (await svc.from('schools').select('id,campuses(id)').eq('slug', s.slug).single()).data; }
    if (!U.get(s.slug + '-owner').pw) { if (!tp) { tp = 'Tmp' + Date.now().toString(36) + '!9'; const { data } = await svc.auth.admin.listUsers({ perPage: 200 }); const u = data.users.find(x => x.email === L.plus(s.slug + '-owner')); await svc.auth.admin.updateUserById(u.id, { password: tp }); L.log('INFO', 'cap-' + s.slug, 'owner temp pw set via admin API (response had none)'); }
      await U.firstSignIn(b, s.slug, s.slug + '-owner', L.plus(s.slug + '-owner'), tp); }
    if (!U.get(s.slug + '-admin1').pw) { const o = await U.session(b, s.slug, s.slug + '-owner'); const r = await L.api(o, 'POST', '/api/executive/staff', { full_name: 'Cap Test Admin', email: L.plus(s.slug + '-admin1'), phone: '+92 300 1234567', role: 'admin', campus_id: sch.campuses[0].id });
      L.log(r.status === 201 ? 'PASS' : 'FAIL', 'cap-admin-' + s.slug, 'status ' + r.status); if (r.status === 201) await U.firstSignIn(b, s.slug, s.slug + '-admin1', L.plus(s.slug + '-admin1'), r.json.onboarding.tempPassword); }
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
