const K = require('./lib.cjs'); const { sb, must, ok, eq, state, step, w } = K;
(async () => {
  const sc = state.school; const [c1, c2] = sc.campuses;
  let O;
  await step('OW-01', 'Owner signs in with the e-mailed password', null, async () => { O = await K.open('owner', `/${sc.slug}/login`, sc.owner, sc.ownerPassword); ok(/\/owner/.test(O.p.url()), O.p.url()); await O.has(c1.name); });
  if (!O) return K.done();
  const R = state.run; const mk = (key, name, role, campus) => ({ key, name, role, campus, email: `qa-bright-${key}-${R}@gmail.com` });
  state.staff ||= [mk('admin1', 'Sadia Rehman', 'School Admin', c1), mk('admin2', 'Bilal Ahmed', 'School Admin', c2), mk('acct1', 'Nadia Hussain', 'Accountant', c1), mk('acct2', 'Usman Tariq', 'Accountant', c2),
    mk('t1', 'Hina Aslam', 'Teacher', c1), mk('t2', 'Faisal Qureshi', 'Teacher', c1), mk('t3', 'Maria Javed', 'Teacher', c1), mk('t4', 'Omar Farooq', 'Teacher', c2)];
  for (const s of state.staff) {
    if (s.id) continue;
    await step(`OW-02-${s.key}`, `Add ${s.role} ${s.name}`, O, async () => {
      await O.go('/owner/staff'); await O.click(/Add Staff Member/);
      await O.fill('name', s.name); await O.pick('Campus', s.campus.name); await O.pick('Role', s.role === 'School Admin' ? /Admin/ : s.role); await O.fill('email', s.email); await O.fill('phone', '0321' + String(1000000 + state.staff.indexOf(s) * 7919));
      await O.p.locator(`${O.d} button[type=submit], button[form=gs-form]`).first().click(); await w(6000);
      const row = must(await sb.from('profiles').select('id,role,campus_id').eq('email', s.email), 'p')[0]; ok(row, 'not saved · ' + (await O.toast()) + ' · ' + (await O.text(O.d).catch(() => '')).slice(0, 200));
      eq(row.campus_id, s.campus.id, 'campus'); s.id = row.id;
      const drawer = await O.p.locator('.drawer.open').innerText().catch(() => ''); const shown = drawer.match(/password\s*\n?\s*([A-Za-z0-9!@#$%^&*_-]{8,})/i); s.password = K.tempPassword(s.email) || (shown && shown[1]); ok(s.password, 'no temporary password shown: ' + drawer.replace(/\s+/g, ' ').slice(0, 300));
      await O.p.keyboard.press('Escape'); await w(500);
    });
  }
  await step('OW-03', 'Staff Directory counts 8 staff, 2 campus admins', O, async () => { await O.go('/owner/staff'); await O.has('Total Staff 8'); await O.has('2/2'); });
  await step('OW-04', 'Send an announcement to all campuses', O, async () => { await O.go('/owner/notices'); await O.click(/New Announcement/); const d = O.d; await O.p.locator(`${d} input[type=text]:visible`).first().fill('Welcome to the new session'); await O.p.locator(`${d} textarea:visible`).first().fill('Classes start on Monday. Please arrive by 8:00 am.'); await O.p.locator(`${d} button`).filter({ hasText: /Publish|Send|Post/ }).last().click(); await w(4000); const n = must(await sb.from('notices').select('title').eq('school_id', sc.id), 'n'); ok(n.some((x) => x.title === 'Welcome to the new session'), 'not saved: ' + (await O.toast())); await O.has('Welcome to the new session'); });
  await K.done();
})().catch((e) => { console.log('STOP', e.message.split('\n')[0]); process.exit(1); });
