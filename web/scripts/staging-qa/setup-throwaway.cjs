// New throwaway school by service role (no e-mail): school, campus, current session, discount rules, 4 users, Class One-A with 4 students (real admin API).
// Usage: node scripts/staging-qa/setup-throwaway.cjs <slug>   then run flows.cjs / promo.cjs with STG_SLUG=<slug>.
const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('setup-throwaway'); const S = L.serviceClient(); const crypto = require('crypto');
const slug = process.argv[2]; if (!/^stg-run-[a-z0-9]+$/.test(slug || '')) { console.error('usage: setup-throwaway.cjs stg-run-<tag>'); process.exit(1); }
const must = r => { if (r.error) throw new Error(r.error.message); return r.data; };
(async () => {
  if (!must(await S.from('schools').select('id').eq('slug', slug).maybeSingle())) {
  const plan = must(await S.from('plan_configs').select('monthly_fee_pkr,student_limit').eq('tier', 'Growth').single());
  const school = must(await S.from('schools').insert({ name: 'QA-STG Run ' + slug.slice(8), slug, city: 'Lahore', country: 'Pakistan', principal_email: slug + '-owner@example.com', plan: 'Growth', status: 'Active', student_limit: plan.student_limit, monthly_fee_pkr: plan.monthly_fee_pkr, assistant_name: 'Mushir', enabled_roles: { group: true, admin: true, teacher: true, accountant: true, parent: true }, features: must(await S.from('schools').select('features').eq('slug', 'stg-cap-growth').single()).features }).select('id').single());
  const campus = must(await S.from('campuses').insert({ school_id: school.id, slug: 'main', name: 'Main Campus', city: 'Lahore', head_name: '' }).select('id').single());
  const d = new Date(Date.now() + 5 * 3600e3), y = d.getUTCFullYear() - (d.getUTCMonth() < 3 ? 1 : 0);
  must(await S.from('academic_sessions').insert({ school_id: school.id, name: `${y}–${String((y + 1) % 100)}`, start_date: `${y}-04-01`, end_date: `${y + 1}-03-31`, is_default: true }));
  must(await S.from('discount_rules').insert({ school_id: school.id, campus_id: campus.id }));
  for (const [tag, role] of [['owner', 'group'], ['admin1', 'admin'], ['acct1', 'accountant'], ['teacher1', 'teacher']]) {
    const email = `${slug}-${tag}@example.com`, pw = 'Stg' + crypto.randomBytes(5).toString('hex') + '#7', campus_id = role === 'group' ? null : campus.id;
    const u = must(await S.auth.admin.createUser({ email, password: pw, email_confirm: true, app_metadata: { role, school_id: school.id, campus_id }, user_metadata: { full_name: 'QA Run ' + tag, role } })).user;
    const row = { school_id: school.id, campus_id, role, full_name: 'QA Run ' + tag, email, must_change_password: false, is_active: true };
    must(await S.from('profiles').upsert({ id: u.id, ...row })); must(await S.from('profiles').update(row).eq('id', u.id)); U.save(`${slug}-${tag}`, email, pw);
  }
  }
  const school = must(await S.from('schools').select('id').eq('slug', slug).single());
  const b = await L.launch(); const c = await U.session(b, slug, slug + '-admin1');
  console.log('class', (await L.api(c, 'POST', '/api/admin/classes', { grade: 'Class One', section: 'A', capacity: 30, tuition_pkr: 8000 })).status);
  for (let i = 1; i <= 4; i++) console.log('student', (await L.api(c, 'POST', '/api/admin/students', { full_name: 'QA Run Pupil ' + i, class_name: 'Class One-A', guardian_name: 'QA Guardian', gen_challan: false })).status);
  console.log(JSON.stringify(must(await S.from('profiles').select('role,campus_id').eq('school_id', school.id)).map(p => `${p.role}:${p.campus_id ? 'campus' : '-'}`))); await b.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
