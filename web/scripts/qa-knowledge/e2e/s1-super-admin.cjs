const K = require('./lib.cjs'); const { sb, must, ok, eq, state, step, w } = K;
(async () => {
  const R = (state.run ||= Date.now().toString(36));
  state.sa ||= { email: `qa-e2e-sa-${R}@gmail.com` };
  if (!state.sa.id) { const { data, error } = await sb.auth.admin.createUser({ email: state.sa.email, password: K.L.TP, email_confirm: true }); if (error) throw error; state.sa.id = data.user.id; must(await sb.from('profiles').insert({ id: data.user.id, role: 'superadmin', full_name: 'QA Platform Admin', email: state.sa.email, is_active: true, must_change_password: false }).select('id'), 'p'); }
  state.school ||= { name: 'Bright Future Academy', slug: `qa-bright-${R}`, owner: `qa-bright-owner-${R}@gmail.com`, ownerName: 'Dr. Ayesha Siddiqui' };
  state.other ||= { name: 'Green Valley School', slug: `qa-green-${R}`, owner: `qa-green-owner-${R}@gmail.com`, ownerName: 'Mr. Kamran Malik' };
  const S = await K.open('superadmin', '/login', state.sa.email, K.L.TP);
  const add = async (sc, campuses, amount) => {
    await S.go('/super-admin/schools'); await S.click(/Add School/);
    const d = S.d; await S.fill('name', sc.name); await S.fill('slug', sc.slug); await S.fill('city', 'Lahore'); await S.fill('address', '12 Canal Road, Gulberg, Lahore'); await S.fill('ownerName', sc.ownerName); await S.fill('ownerPhone', '03001234567'); await S.fill('admin', sc.owner); await S.fill('amount', amount); await S.fill('students', 60);
    if (campuses > 1) { await S.p.locator(`${d} button:visible`).filter({ hasText: /Multi/ }).first().click(); await w(600); await S.fill('campCount', campuses); await w(400); }
    await S.p.locator(`${d} button[type=submit], button[form=school-form]`).first().click(); await w(9000);
    const row = must(await sb.from('schools').select('*').eq('slug', sc.slug), 's')[0]; ok(row, 'school not saved · ' + (await S.text(d).catch(() => '')).slice(0, 300) + ' · ' + (await S.toast()));
    sc.id = row.id; return row;
  };
  await step('SA-01', 'Add a two-campus school', S, async () => { const row = await add(state.school, 2, 25000); const c = must(await sb.from('campuses').select('id,name').eq('school_id', row.id).order('created_at'), 'c'); eq(c.length, 2, 'campuses'); state.school.campuses = c; eq(row.status, 'Active', 'status'); return `${c.map((x) => x.name).join(', ')} · due ${row.next_invoice_date}`; });
  await step('SA-02', 'Credentials e-mail captured for the owner', S, async () => { state.school.ownerPassword = K.tempPassword(state.school.owner); ok(state.school.ownerPassword, 'no password in mail'); });
  await step('SA-03', 'Add a second school (isolation)', S, async () => { const row = await add(state.other, 1, 12000); const c = must(await sb.from('campuses').select('id,name').eq('school_id', row.id), 'c'); eq(c.length, 1, 'campuses'); state.other.campuses = c; state.other.ownerPassword = K.tempPassword(state.other.owner); ok(state.other.ownerPassword, 'no password'); });
  await step('SA-04', 'Schools list and Overview count both schools', S, async () => { await S.go('/super-admin/schools'); await S.has(state.school.name); await S.has(state.other.name); const n = must(await sb.from('schools').select('id').is('deleted_at', null), 'n').length; await S.go('/super-admin'); await S.has(String(n)); });
  await K.done();
})().catch((e) => { console.log('STOP', e.message.split('\n')[0]); process.exit(1); });
