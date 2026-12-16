// Creates QA-Test throwaway tenants + users in the LOCAL DB (no email is sent: direct service-client inserts, never POST /api/super-admin/schools).
const L = require('./sa-lib.cjs'); const { sb } = L;
(async () => {
  const I = L.ids();
  async function school(slug, name) {
    const { data: s, error } = await sb.from('schools').insert({ name, slug, city: 'QA-Test City', country: 'Pakistan', principal_email: `qa-test-${slug}@ilmchain.test`, plan: 'Growth', status: 'Active', student_limit: 800, monthly_fee_pkr: 28000,
      enabled_roles: { group: true, admin: true, teacher: true, accountant: true, parent: true }, features: { campuses: true, students: true, attendance: true, fees: true, expenses: true, ptm: true, complaints: true, guides: true, online: true, diary: true, testsched: true, testreports: true, exams: true, siblings: true } }).select('id,slug,name').single();
    if (error) throw new Error('school ' + error.message);
    const { data: c, error: ce } = await sb.from('campuses').insert({ school_id: s.id, slug: 'campus-1', name: 'QA-Test Campus 1', city: 'QA-Test City', head_name: '' }).select('id').single();
    if (ce) throw new Error('campus ' + ce.message);
    await sb.from('academic_sessions').insert({ school_id: s.id, name: '2026–27', start_date: '2026-04-01', end_date: '2027-03-31', is_default: true });
    await sb.from('discount_rules').insert({ school_id: s.id, campus_id: c.id });
    I.schools.push(s.id); L.saveIds(I); return { ...s, campus: c.id };
  }
  async function user(email, role, name, sch, campus, extra = {}) {
    const { data, error } = await sb.auth.admin.createUser({ email, password: L.TP, email_confirm: true, user_metadata: { full_name: name, role } });
    if (error) throw new Error('user ' + email + ' ' + error.message);
    I.users.push(data.user.id); L.saveIds(I);
    const { error: pe } = await sb.from('profiles').insert({ id: data.user.id, school_id: sch, campus_id: campus, role, full_name: name, email, title: role, must_change_password: false, is_active: true, ...extra });
    if (pe) throw new Error('profile ' + pe.message);
    return data.user.id;
  }
  const A = await school('qa-test-school-one', 'QA-Test School One');
  const B = await school('qa-test-school-two', 'QA-Test School Two');
  const U = {};
  for (const r of ['group', 'admin', 'accountant', 'teacher', 'parent']) U[r] = await user(`qa-test-${r}@ilmchain.test`, r, `QA-Test ${r}`, A.id, ['group'].includes(r) ? null : A.campus);
  U.adminB = await user('qa-test-admin-b@ilmchain.test', 'admin', 'QA-Test admin B', B.id, B.campus);
  U.saForced = await user('qa-test-sa-forced@ilmchain.test', 'superadmin', 'QA-Test SA forced', null, null, { must_change_password: true });
  U.saInactive = await user('qa-test-sa-inactive@ilmchain.test', 'superadmin', 'QA-Test SA inactive', null, null, { is_active: false });
  U.adminInactive = await user('qa-test-admin-inactive@ilmchain.test', 'admin', 'QA-Test admin inactive', A.id, A.campus, { is_active: false });
  I.A = A; I.B = B; I.U = U; L.saveIds(I);
  console.log('SETUP OK', { schools: I.schools.length, users: I.users.length });
})().catch(e => { console.error('SETUP FAIL', e.message); process.exit(1); });
