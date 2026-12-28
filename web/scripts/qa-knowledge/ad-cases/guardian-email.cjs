// School Admin changes a student's guardian e-mail (parent login). Makes its own students and logins, removes them after.
const K = require('./lib.cjs'); const S = K.suite('guardian-email');
const PREFIX = 'Zara QA Mail', DOMAIN = '@mailqa.ilmchain.test';
const mail = (n) => `${n}${DOMAIN}`;
(async () => {
  const U = K.users(); const { p, ctx, log } = await K.session(U.admin); const sid = await K.school(), cid = await K.campus(), other = await K.campus('DHA Campus').catch(() => null);
  const clean = async () => {
    for (const s of K.must(await K.sb.from('students').select('id').eq('school_id', sid).like('full_name', PREFIX + '%'), 'mine')) { await K.sb.from('fee_challans').delete().eq('student_id', s.id); await K.sb.from('students').delete().eq('id', s.id); }
    for (const pr of K.must(await K.sb.from('profiles').select('id').eq('school_id', sid).like('email', '%' + DOMAIN), 'profiles')) { await K.sb.from('profiles').delete().eq('id', pr.id); await K.sb.auth.admin.deleteUser(pr.id); }
  };
  await clean();
  const cls = K.must(await K.sb.from('classes_sections').select('*').eq('campus_id', cid).eq('session_id', (await K.sessionId()).id), 'cls');
  const a = cls.find((c) => c.grade === 'Class Two' && c.section === 'A'), b = cls.find((c) => c.grade === 'Class Two' && c.section === 'B');
  const label = (c) => `${c.grade}-${c.section}`;
  const row = async (id) => K.must(await K.sb.from('students').select('*').eq('id', id).single(), 'student');
  const admit = async (name, email) => { const r = await K.api(ctx, 'POST', '/api/admin/students', { full_name: `${PREFIX} ${name}`, class_name: label(a), guardian_name: 'Mail Guardian', guardian_phone: '+92 300 7654321', guardian_email: email, gender: 'Female' }); K.eq(r.status, 201, 'admit ' + name + ' ' + JSON.stringify(r.json)); const d = r.json.data ?? r.json; return { id: d.student.id, password: d.guardian?.tempPassword }; };
  const patch = async (id, extra, who = ctx) => { const s = await row(id); return K.api(who, 'PATCH', '/api/admin/students', { id, full_name: s.full_name, class_name: s.class_name, guardian_name: s.guardian_name, guardian_phone: s.guardian_phone, gender: s.gender ?? '', ...extra }); };
  const signIn = async (email, password) => { const { error } = await K.L.anon.auth.signInWithPassword({ email, password }); return !error; };
  const login = async (email) => K.must(await K.sb.from('profiles').select('id').eq('email', email).maybeSingle(), 'login');

  let one, two, bare;
  await S.t('AD-STU-26', 'Smoke', 'Edit a student’s guardian email that is a parent login', 'Saved; same password signs in with the new email, not the old', async () => {
    one = await admit('One', mail('old')); two = await admit('Two', mail('old'));
    if (other) K.must(await K.sb.from('students').update({ campus_id: other, class_id: null }).eq('id', two.id), 'move');
    const before = (await login(mail('old'))).id;
    const r = await patch(one.id, { guardian_email: ` New${DOMAIN.toUpperCase()} ` }); K.eq(r.status, 200, JSON.stringify(r.json));
    K.eq((await row(one.id)).guardian_email, mail('new'), 'student'); K.eq((await login(mail('new')))?.id, before, 'same login');
    K.ok(await signIn(mail('new'), one.password), 'new email cannot sign in'); K.ok(!(await signIn(mail('old'), one.password)), 'old email still signs in');
  });
  await S.t('AD-STU-27', 'Regression', 'A sibling on the same login, on another campus', 'Sibling’s email changes too', async () => { K.ok(other, 'no second campus'); K.eq((await row(two.id)).guardian_email, mail('new'), 'sibling'); });
  await S.t('AD-STU-28', 'Security', 'Change to an email used by staff or another parent', '409; student and login unchanged', async () => {
    await admit('Other', mail('taken'));
    for (const e of [U.admin, mail('taken')]) { const r = await patch(one.id, { guardian_email: e }); K.eq(r.status, 409, e); }
    K.eq((await row(one.id)).guardian_email, mail('new'), 'student'); K.ok(await signIn(mail('new'), one.password), 'login');
  });
  await S.t('AD-STU-29', 'Regression', 'Clear the email of a student with a parent login', 'Refused', async () => { K.eq((await patch(one.id, { guardian_email: '' })).status, 409, 'status'); K.eq((await row(one.id)).guardian_email, mail('new'), 'email'); });
  await S.t('AD-STU-30', 'Regression', 'Save a student without the email field', 'Email unchanged', async () => { K.eq((await patch(one.id, {})).status, 200, 'status'); K.eq((await row(one.id)).guardian_email, mail('new'), 'email'); });
  await S.t('AD-STU-31', 'Regression', 'New email sent with a move to a full section', 'Refused; login unchanged', async () => {
    const filler = await admit('Filler', '');
    K.must(await K.sb.from('students').update({ class_id: b.id, class_name: label(b) }).eq('id', filler.id), 'fill');
    const n = K.must(await K.sb.from('students').select('id').eq('campus_id', cid).eq('class_name', label(b)).eq('is_active', true), 'b').length;
    K.must(await K.sb.from('classes_sections').update({ capacity: n }).eq('id', b.id), 'cap');
    try { const r = await patch(one.id, { guardian_email: mail('moved'), class_name: label(b) }); K.eq(r.status, 409, JSON.stringify(r.json)); K.ok(await signIn(mail('new'), one.password), 'login changed'); }
    finally { await K.sb.from('classes_sections').update({ capacity: b.capacity }).eq('id', b.id); }
  });
  await S.t('AD-STU-32', 'Regression', 'Add an email to a student with none; then clear one with no login', 'Login created and linked', async () => {
    bare = await admit('Bare', '');
    K.eq((await patch(bare.id, { guardian_email: mail('bare') })).status, 200, 'status');
    const pr = await login(mail('bare')); K.ok(pr, 'no login'); K.eq(K.must(await K.sb.from('parent_students').select('parent_id').eq('student_id', bare.id), 'link')[0]?.parent_id, pr.id, 'link');
  });
  await S.t('AD-STU-33', 'Regression', 'Parent portal off: add an email, then clear it', 'Saved both times; no login', async () => {
    const roles = K.must(await K.sb.from('schools').select('enabled_roles').eq('id', sid).single(), 'r').enabled_roles;
    K.must(await K.sb.from('schools').update({ enabled_roles: { ...roles, parent: false } }).eq('id', sid), 'off');
    try { const s = await admit('Off', ''); K.eq((await patch(s.id, { guardian_email: mail('off') })).status, 200, 'add'); K.eq((await row(s.id)).guardian_email, mail('off'), 'saved'); K.ok(!(await login(mail('off'))), 'login made'); K.eq((await patch(s.id, { guardian_email: '' })).status, 200, 'clear'); K.eq((await row(s.id)).guardian_email, null, 'cleared'); }
    finally { await K.sb.from('schools').update({ enabled_roles: roles }).eq('id', sid); }
  });
  await S.t('AD-STU-34', 'Smoke', 'Edit Details drawer: gender dropdown and email', 'Both editable; saved and shown after reload; no console errors', async () => {
    log.console.length = 0;
    const open = async () => { await K.go(p, '/admin/students'); await p.fill('#content input[type=search]', `${PREFIX} One`); await K.w(700); await p.locator('#content tbody tr', { hasText: `${PREFIX} One` }).first().click(); await K.w(1200); await p.locator('.drawer.open').getByRole('button', { name: 'Edit Details' }).click(); await K.w(900); };
    await open(); const d = p.locator('.drawer.open');
    const gender = d.locator('.field').filter({ has: p.locator('.lbl', { hasText: 'Gender' }) }).locator('input.ss-input');
    await K.choose(p, gender, 'Male'); await d.locator('[name=email]').fill(mail('ui'));
    await p.screenshot({ path: K.OUT + '/shots/email-drawer.png' });
    await d.getByRole('button', { name: /Save/ }).last().click(); await K.w(3500);
    const s = await row(one.id); K.eq(s.gender, 'Male', 'gender'); K.eq(s.guardian_email, mail('ui'), 'email');
    await open(); K.eq(await p.locator('.drawer.open [name=email]').inputValue(), mail('ui'), 'shown');
    K.ok(!log.console.length, log.console[0]);
  });
  await clean(); await S.done(); process.exit(0);
})();
