// Campus isolation through the API for every campus admin and accountant of School B. Targets are throwaway
// rows (tag QA-STG-ISO) in another campus of the same school; each write is followed by a service-role re-read.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('sec-campus'); const S = L.serviceClient();
const must = async q => { const r = await q; if (r.error) throw new Error(r.error.message); return r.data; };
const out = []; const rec = (who, id, ok, detail) => { out.push({ who, id, ok, detail }); console.log(ok ? 'PASS' : 'FAIL', who, id, '::', detail); };
(async () => {
  const school = (await must(S.from('schools').select('id').eq('slug', 'roshan').single())).id;
  const campuses = await must(S.from('campuses').select('id,slug').eq('school_id', school).order('slug'));
  const session = (await must(S.from('academic_sessions').select('id').eq('school_id', school).eq('is_default', true).limit(1)))[0].id;
  const fx = {};
  for (const c of campuses) {
    const base = { school_id: school, campus_id: c.id, session_id: session };
    const find = async (t, m) => (await must(S.from(t).select('*').match(m).limit(1)))[0];
    const make = async (t, m, extra) => (await find(t, m)) || must(S.from(t).insert({ ...m, ...extra }).select().single());
    const cls = await make('classes_sections', { ...base, grade: 'QA-STG-ISO', section: 'Z' });
    const stu = await make('students', { school_id: school, admission_no: 'QA-STG-ISO-' + c.slug }, { ...base, class_id: cls.id, class_name: 'QA-STG-ISO-Z', full_name: 'QA-STG ISO ' + c.slug, guardian_name: 'QA-STG Guardian' });
    const ch = await make('fee_challans', { school_id: school, challan_no: 'QA-STG-ISO-' + c.slug }, { ...base, student_id: stu.id, billing_month: '2026-12', due_date: '2026-12-28', tuition_pkr: 1000 });
    fx[c.id] = { slug: c.slug, cls, stu, ch };
  }
  const br = await L.launch();
  const snap = async f => JSON.stringify([await must(S.from('classes_sections').select('*').eq('id', f.cls.id)), await must(S.from('students').select('*').eq('id', f.stu.id)), await must(S.from('fee_challans').select('*').eq('id', f.ch.id))]);
  for (const role of ['admin', 'acct']) for (const n of [1, 2, 3]) {
    const tag = `roshan-${role}${n}`; const u = U.get(tag);
    const me = await must(S.from('profiles').select('campus_id').eq('email', u.email).single());
    const ctx = await U.session(br, 'roshan', tag); const mine = fx[me.campus_id];
    for (const f of Object.entries(fx).filter(([id]) => id !== me.campus_id).map(x => x[1])) {
      const label = `${mine.slug}->${f.slug}`; const before = await snap(f);
      const reads = role === 'acct' ? [`/api/accountant/challans?studentId=${f.stu.id}`, `/api/accountant/payments?studentId=${f.stu.id}`, `/api/accountant/payments?challanId=${f.ch.id}`, '/api/accountant/challans'] : ['/api/admin/students', `/api/admin/students?campusId=${f.stu.campus_id}`];
      for (const p of reads) { const r = await L.api(ctx, 'GET', p); const t = JSON.stringify(r.json) || ''; const leak = [f.stu.admission_no, f.ch.challan_no, f.stu.full_name].filter(x => t.includes(x)); rec(tag, `${label} GET ${p.split('?')[0]}`, r.status < 500 && !leak.length, `${r.status} leaked=${leak.length}`); }
      const writes = role === 'acct' ? [['POST', '/api/accountant/payments', { challan_id: f.ch.id, amount_pkr: 10, method: 'Cash', paid_date: '2026-12-24' }], ['PATCH', '/api/accountant/challans', { id: f.ch.id, discount_amount_pkr: 500, discount_type: 'Special', discount_reason: 'QA-STG iso' }]] : [['DELETE', `/api/admin/classes?id=${f.cls.id}`]];
      for (const [m, p, body] of writes) { const r = await L.api(ctx, m, p, body); rec(tag, `${label} ${m} ${p.split('?')[0]}`, r.status >= 400 && r.status < 500, `${r.status} ${JSON.stringify(r.json).slice(0, 80)}`); }
      rec(tag, `${label} target unchanged`, before === await snap(f), 'class, student, challan');
    }
    await ctx.close();
  }
  await br.close(); fs.writeFileSync(path.join(L.OUT, 'logs', 'sec-campus.json'), JSON.stringify(out, null, 1));
  console.log(`cases ${out.length}, failed ${out.filter(x => !x.ok).length}`);
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
