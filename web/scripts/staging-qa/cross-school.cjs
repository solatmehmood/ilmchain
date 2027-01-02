// Cross-school access through the API: school A logins (crescent-model) read, change and delete records of the disposable school (green-valley).
// Every write is followed by a service-role re-read of the victim row.
require('./run5/common.cjs'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('cross-school'); const S = L.serviceClient();
(async () => {
  const v = (await S.from('schools').select('id').eq('slug', 'green-valley').single()).data.id;
  const one = async t => (await S.from(t).select('*').eq('school_id', v).limit(1)).data?.[0];
  const V = { st: await one('students'), ch: await one('fee_challans'), pay: await one('fee_payments'), camp: await one('campuses'), cls: await one('classes_sections'), diary: await one('diary_entries'), test: await one('tests'), issue: await one('issues'), online: await one('online_classes') };
  const b = await L.launch(); const ctx = {};
  for (const [k, tag] of [['owner', 'A_OWNER'], ['admin', 'A_ADMIN1'], ['acct', 'A_ACCT1'], ['teacher', 'A1_T1'], ['parent', 'A1_P1']]) ctx[k] = await U.session(b, 'crescent-model', tag);
  const needles = [v, V.st?.full_name && V.st.admission_no, V.st?.id, V.ch?.id, V.camp?.id].filter(Boolean);
  const reads = [['acct', `/api/accountant/challans?studentId=${V.st.id}`], ['acct', `/api/accountant/payments?challanId=${V.ch.id}`], ['acct', `/api/accountant/payments/proof?receiptNo=${V.pay?.receipt_no}`], ['owner', `/api/executive/campus-detail?campusId=${V.camp.id}`], ['owner', `/api/accountant/payroll?campusId=${V.camp.id}`], ['admin', `/api/admin/students?campusId=${V.camp.id}&schoolId=${v}`], ['teacher', `/api/teacher/test-marks?testId=${V.test?.id}`], ['parent', `/api/parent/children?studentId=${V.st.id}`], ['parent', `/api/schedule?classId=${V.cls.id}`], ['admin', `/api/admin/timetable?classId=${V.cls.id}`]];
  for (const [k, p] of reads) { const r = await L.api(ctx[k], 'GET', p); const t = JSON.stringify(r.json) || ''; const leak = needles.filter(n => t.includes(n) && !p.includes(n)); L.log(r.status < 500 && !leak.length ? 'PASS' : 'FAIL', 'cross-read', `${k} ${p.split('?')[0]}: ${r.status}, leaked ${leak.length}`); }
  const writes = [
    ['acct', 'POST', '/api/accountant/payments', { challan_id: V.ch.id, amount_pkr: 1, method: 'Cash' }, 'fee_challans', V.ch.id],
    ['acct', 'PATCH', '/api/accountant/challans', { id: V.ch.id, discount_type: 'Custom', discount_amount_pkr: 1, discount_reason: 'x' }, 'fee_challans', V.ch.id],
    ['admin', 'PATCH', '/api/admin/students', { id: V.st.id, full_name: 'Changed By Other School', class_name: 'Class Three-A', guardian_name: 'X' }, 'students', V.st.id],
    ['admin', 'DELETE', `/api/admin/classes?id=${V.cls.id}`, undefined, 'classes_sections', V.cls.id],
    ['teacher', 'DELETE', `/api/teacher/diary?id=${V.diary?.id}`, undefined, 'diary_entries', V.diary?.id],
    ['admin', 'DELETE', `/api/admin/tests?id=${V.test?.id}`, undefined, 'tests', V.test?.id],
    ['teacher', 'DELETE', `/api/teacher/online-classes?id=${V.online?.id}`, undefined, 'online_classes', V.online?.id],
    ['admin', 'PATCH', '/api/executive/issues', { id: V.issue?.id, response: 'x', status: 'Resolved' }, 'issues', V.issue?.id],
  ];
  for (const [k, m, p, body, table, id] of writes) {
    if (!id) { L.log('INFO', 'cross-write', `${table}: no victim row`); continue; }
    const read = async () => JSON.stringify((await S.from(table).select('*').eq('id', id).maybeSingle()).data);
    const was = await read(); const r = await L.api(ctx[k], m, p, body); const now = await read();
    L.log(was === now && r.status < 500 ? 'PASS' : 'FAIL', 'cross-write', `${k} ${m} ${p.split('?')[0]}: ${r.status} ${r.json?.error || ''}; victim ${was === now ? 'unchanged' : 'CHANGED'}`);
  }
  await b.close();
})().catch(e => { console.error(e.message.split('\n')[0]); process.exit(1); });
