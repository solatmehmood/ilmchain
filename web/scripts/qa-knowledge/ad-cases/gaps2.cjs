/* Older cases that had no equivalent in Run 2. */
const K = require('./lib.cjs'); const S = K.suite('gaps2');
(async () => {
  const sid = await K.school(), cid = await K.campus(), ses = (await K.sessionId()).id;
  const { p, ctx } = await K.session(K.users().admin);
  const d = () => p.locator('.drawer.open');
  const text = async () => (await p.locator('#content').innerText()).replace(/\s+/g, ' ');
  const cls = K.must(await K.sb.from('classes_sections').select('*').eq('campus_id', cid).eq('session_id', ses), 'c');
  const studs = async (c) => K.must(await K.sb.from('students').select('id,full_name').eq('campus_id', cid).eq('class_name', c).eq('is_active', true).order('full_name').limit(3), 's');
  const promo = async (c) => { await K.go(p, '/admin/promotion'); await p.locator('#content tbody tr').first().waitFor({ timeout: 60000 }); await K.w(1500); await p.locator('#content tbody tr', { hasText: c }).first().getByRole('button', { name: 'Review Students' }).click(); await K.w(1200); };
  const dec = async (s) => { await p.fill('input[aria-label="Search student"]', s.full_name); await K.w(600); const i = p.locator(`input[aria-label="Decision for ${s.full_name}"]`).first(); return (await i.inputValue()) || 'Choose'; };

  await S.t('AD-PRM-16', 'Regression', 'Final Term 40%, 39% and no marks', 'Promote, Repeat, Choose', async () => {
    const [a, b, c] = await studs('Class Three-A');
    const kept = K.must(await K.sb.from('promotion_items').select('*').in('student_id', [a.id, b.id, c.id]), 'kept'); await K.sb.from('promotion_items').delete().in('student_id', [a.id, b.id, c.id]);
    const mark = (s, n) => ({ school_id: sid, campus_id: cid, session_id: ses, student_id: s.id, term: 'Final Term', subject: 'English', obtained_marks: n, total_marks: 100 });
    K.must(await K.sb.from('exam_marks').insert([mark(a, 40), mark(b, 39)]).select('id'), 'ins');
    try { await promo('Class Three-A'); const got = [await dec(a), await dec(b), await dec(c)]; K.eq(got.join(','), 'Promote,Repeat,Choose', 'decisions'); }
    finally { await K.sb.from('exam_marks').delete().eq('session_id', ses).eq('subject', 'English').in('student_id', [a.id, b.id]); if (kept.length) await K.sb.from('promotion_items').upsert(kept); }
  });

  await S.t('AD-STF-15', 'Regression', 'Change a teacher to accountant and back', 'Role saved; no class field for an accountant', async () => {
    const own = cls.find((c) => c.teacher_id); K.must(await K.sb.from('classes_sections').update({ teacher_id: null }).eq('id', own.id).select('id'), 'u'); const freeId = own.teacher_id; const free = K.must(await K.sb.from('profiles').select('id,full_name,email').eq('id', freeId), 't')[0];
    K.ok(free, 'teacher');
    const edit = async (role) => { await K.go(p, '/admin/staff'); await K.w(3500); await p.locator('#content input[type=search], #content input[placeholder*="Search" i]').first().fill(free.email); await K.w(800); await p.locator('#content tbody tr').first().locator('button[aria-label^="Edit" i], button[title^="Edit" i]').first().click(); await K.w(1200); await d().locator('button.rcard', { hasText: role }).first().click(); await K.w(600); const t = await d().innerText(); await d().locator('button.btn-primary').last().click(); await K.w(5000); return t; };
    try { const t = await edit('Accountant'); K.ok(!/Class And Subject/i.test(t), 'class field shown'); const r = K.must(await K.sb.from('profiles').select('role').eq('id', free.id).single(), 'r'); K.eq(r.role, 'accountant', 'role'); }
    finally { await K.sb.from('profiles').update({ role: 'teacher' }).eq('id', free.id); await K.sb.from('classes_sections').update({ teacher_id: freeId }).eq('id', own.id); }
  });

  await S.t('AD-CMP-12', 'Regression', 'School Owner replies to a message', 'School Admin and the sender see the reply with the owner’s name', async () => {
    const parent = await K.session('qa-cg-res-parent@ilmchain.test');
    const made = await K.api(parent.ctx, 'POST', '/api/parent/feedback', { type: 'Complaint', subject: 'QA owner reply check', detail: 'Please reply.', category: 'Other' }); K.ok(made.status < 300, 'create ' + made.status);
    try {
      const row = K.must(await K.sb.from('issues').select('id').eq('subject', 'QA owner reply check').single(), 'i');
      const owner = await K.session(K.users().owner); const r = await K.api(owner.ctx, 'PATCH', '/api/executive/issues', { id: row.id, official_response: 'Owner reply for QA.', status: 'Resolved' }); K.ok(r.status < 300, 'reply ' + r.status);
      const name = K.must(await K.sb.from('profiles').select('full_name').eq('email', K.users().owner).single(), 'o').full_name;
      await K.go(p, '/admin/complaints'); await K.w(3500); await p.fill('input[aria-label="Search complaints and feedback"]', 'QA owner reply check'); await K.w(800); await p.locator('#content tbody tr', { hasText: 'QA owner reply check' }).first().click(); await K.w(1200); const t = await d().innerText(); K.ok(t.includes('Owner reply for QA.') && t.includes(name), 'admin drawer: ' + t.slice(-300));
      const seen = await K.api(parent.ctx, 'GET', '/api/parent/feedback'); K.ok(JSON.stringify(seen.json).includes(name), 'parent does not get the name');
    } finally { await K.sb.from('issues').delete().eq('subject', 'QA owner reply check'); }
  });

  await S.t('AD-TT-14', 'Regression', 'Two classes with different lesson times', 'Each class shows its own times', async () => {
    const times = K.must(await K.sb.from('timetable_period_times').select('*').in('class_id', cls.map((c) => c.id)), 'pt');
    if (new Set(times.map((r) => r.class_id)).size === 1) { const b = cls.find((c) => c.grade === 'Class One' && c.section === 'B'); const later = (t) => { const [h, m] = t.split(':'); return `${String(Number(h) + 1).padStart(2, '0')}:${m}:00`; }; times.push(...K.must(await K.sb.from('timetable_period_times').insert(times.map(({ id, created_at, ...r }) => ({ ...r, class_id: b.id, start_time: later(r.start_time), end_time: later(r.end_time) }))).select(), 'ins')); }
    const by = {}; times.forEach((r) => (by[r.class_id] ||= []).push(JSON.stringify(r)));
    const ids = Object.keys(by); K.ok(ids.length >= 2, `only ${ids.length} class(es) with times: run timetable.cjs first`);
    const shown = [];
    for (const id of ids.slice(0, 2)) { const c = cls.find((x) => x.id === id); await K.go(p, '/admin/timetable'); await K.w(2500); await p.locator('#content button', { hasText: new RegExp(`^${c.grade}-${c.section}$`) }).first().click(); await K.w(1500); shown.push(((await text()).match(/\d\d:\d\d – \d\d:\d\d/g) || []).slice(0, 2).join(' ')); }
    K.ok(shown[0] && shown[1] && shown[0] !== shown[1], 'shown: ' + shown.join(' | '));
    return shown.join(' | ');
  });

  await S.t('AD-CLS-10', 'Regression', 'School Admin changes a class fee', 'The Accountant class list shows the new total', async () => {
    const acct = await K.session(K.users().accountant); const c = cls.find((x) => x.grade === 'Class Three' && x.section === 'A');
    const fee = K.must(await K.sb.from('fee_structures').select('*').eq('session_id', ses).eq('campus_id', cid).eq('grade', c.grade).single(), 'f');
    try {
      await K.go(p, '/admin/setup?tab=classes'); await K.w(3500); await p.locator('[aria-label="Edit Class Three-A"]').click(); await K.w(900); await d().locator('[name=tuition]').fill(String(fee.tuition_pkr + 111)); await d().locator('button.btn-primary').last().click(); await K.w(5000);
      const total = (fee.tuition_pkr + 111 + fee.activity_pkr + fee.computer_pkr).toLocaleString('en-US');
      await K.go(acct.p, '/accountant/challans'); await K.w(8000); const t = (await acct.p.locator('#content').innerText()).replace(/\s+/g, ' '); K.ok(t.includes(total), `total ${total} not on the accountant page: ${t.slice(0, 250)}`);
    } finally { await K.sb.from('fee_structures').update({ tuition_pkr: fee.tuition_pkr }).eq('id', fee.id); }
  });
  await S.done(); process.exit(0);
})();
