// School Owner: page figures against the database. LOCAL DB ONLY. Env: QA_SLUG + QA_PREFIX of a seeded school.
const K = require('../ad-cases/lib.cjs'); const S = K.suite('so-calc');
const P = process.env.QA_PREFIX || 'qa-cg';
(async () => {
  const { p } = await K.session(`${P}-owner@ilmchain.test`); const sid = await K.school();
  const all = async (t, sel) => { const out = []; for (let i = 0; ; i += 1000) { const r = K.must(await K.sb.from(t).select(sel).eq('school_id', sid).order('id').range(i, i + 999), t); out.push(...r); if (r.length < 1000) return out; } };
  const text = async (route) => { await K.go(p, '/owner' + route); await K.w(2500); return (await p.locator('#content').innerText()).replace(/\s+/g, ' '); };
  const students = (await all('students', 'id,campus_id,class_name,roll_no,admission_no,full_name,is_active')).filter((s) => s.is_active);
  const staff = (await all('profiles', 'id,campus_id,role,is_active')).filter((x) => x.is_active && ['admin', 'accountant', 'teacher'].includes(x.role));
  const campuses = K.must(await K.sb.from('campuses').select('id,name').eq('school_id', sid), 'c');
  const n = (v) => v.toLocaleString('en-US'); const has = (t, s) => K.ok(t.includes(s), `missing "${s}" in: ${t.slice(0, 400)}`);
  await S.t('SO-CALC-01', 'Regression', 'Overview cards', 'Current students, active staff without the owner', async () => { const t = await text(''); has(t, `Total Campuses ${campuses.length}`); has(t, `Total Students ${n(students.length)}`); has(t, `Total Staff ${staff.length}`); });
  await S.t('SO-CALC-02', 'Regression', 'Campus list students', 'Each campus matches the database', async () => { await K.go(p, '/owner/campuses'); await K.w(2500); const rows = (await p.locator('#content tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')); for (const c of campuses) { const row = rows.find((r) => r.includes(c.name)); K.ok(row, 'no row ' + c.name); has(row, ` ${students.filter((s) => s.campus_id === c.id).length} `); } });
  await S.t('SO-CALC-03', 'Regression', 'Staff Directory counts', 'Total, teacher and accountant counts match', async () => { const t = await text('/staff'); has(t, `Total Staff ${staff.length}`); has(t, `Teachers ${staff.filter((x) => x.role === 'teacher').length}`); has(t, `Accountants ${staff.filter((x) => x.role === 'accountant').length}`); });
  await S.t('SO-STU-02', 'Regression', 'Students: search a roll number', 'Roll numbers shown, no admission numbers; that roll number found', async () => { await text('/students'); const shown = await p.locator('#content').innerText(); K.ok(shown.includes('Roll No.'), 'no roll numbers'); K.ok(!students.some((s) => s.admission_no && shown.includes(s.admission_no)), 'admission number shown'); const s = students.find((x) => x.roll_no); await p.fill('#content input[type=search]', String(s.roll_no)); await K.w(900); has((await p.locator('#content').innerText()).replace(/\s+/g, ' '), `Roll No. ${s.roll_no}`); });
  const money = (await all('fee_challans', 'id,campus_id,billing_month,tuition_pkr,activity_pkr,computer_pkr,extra_charges,discount_amount_pkr,fine_pkr,paid_pkr')).filter((c) => c.billing_month === '2026-12');
  const due = (c) => Math.max(0, +c.tuition_pkr + +c.activity_pkr + +c.computer_pkr + +c.fine_pkr + (c.extra_charges || []).reduce((a, e) => a + +(e.amount || 0), 0) - +c.discount_amount_pkr);
  const sum = (rows, f) => rows.reduce((a, c) => a + f(c), 0);
  await S.t('SO-CALC-01M', 'Regression', 'Overview money cards', 'Month billed and collected match', async () => { K.ok(money.length, 'no challans'); const t = await text(''); const billed = sum(money, due), got = sum(money, (c) => +c.paid_pkr); has(t, `PKR ${n(got)}`); has(t, `of PKR ${n(billed)} billed`); });
  await S.t('SO-FIN-02M', 'Regression', 'Fees cards', 'Collected, billed, pending, percentage match', async () => { const t = await text('/finance'); const billed = sum(money, due), got = sum(money, (c) => +c.paid_pkr); has(t, `PKR ${n(got)}`); has(t, `${Math.round((got / billed) * 100)}% of PKR ${n(billed)} billed`); has(t, `PKR ${n(Math.max(0, billed - got))}`); return `${n(got)} of ${n(billed)}`; });
  await S.done(); process.exit(0);
})().catch((e) => { console.log(e.message.split('\n')[0]); process.exit(1); });
