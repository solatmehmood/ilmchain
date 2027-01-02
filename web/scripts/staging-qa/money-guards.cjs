// On green-valley (adds payments): double payment at once, overpayment, back date, 1Link reference reuse.
require('./run5/common.cjs'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('money-guards'); const S = L.serviceClient(); const slug = 'green-valley';
const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
(async () => {
  const school = (await S.from('schools').select('id').eq('slug', slug).single()).data.id;
  const total = v => v.tuition_pkr + v.activity_pkr + v.computer_pkr + (v.extra_charges || []).reduce((a, x) => a + Number(x.amount_pkr ?? x.amount ?? 0), 0) - v.discount_amount_pkr + v.fine_pkr;
  const open = (await S.from('fee_challans').select('*').eq('school_id', school)).data.filter(v => total(v) > v.paid_pkr);
  if (open.length < 2) { L.log('INFO', 'money', `only ${open.length} unpaid vouchers`); return; }
  const b = await L.launch(); const c = await U.session(b, slug, 'D_ACCT1'); const pay = (v, extra) => L.api(c, 'POST', '/api/accountant/payments', { challan_id: v.id, amount_pkr: total(v) - v.paid_pkr, method: 'Cash', paid_date: today, ...extra });
  const [x, y] = open; const ref = 'QA1L' + Date.now().toString().slice(-8);
  let r = await pay(x, { paid_date: '2026-12-01' }); L.log(r.status === 400 ? 'PASS' : 'FAIL', 'money', `back-dated payment: ${r.status}`);
  r = await pay(x, { amount_pkr: total(x) + 5000 }); L.log(r.status >= 400 && r.status < 500 ? 'PASS' : 'FAIL', 'money', `overpayment: ${r.status} ${r.json?.error || ''}`);
  const two = await Promise.all([pay(x, { method: 'Online (1Link)', reference: ref }), pay(x, { method: 'Online (1Link)', reference: ref })]);
  const rows = (await S.from('fee_payments').select('amount_pkr').eq('challan_id', x.id)).data; const v = (await S.from('fee_challans').select('*').eq('id', x.id).single()).data;
  L.log(two.filter(t => t.status < 300).length === 1 && v.paid_pkr === total(v) && rows.reduce((a, p) => a + p.amount_pkr, 0) === v.paid_pkr ? 'PASS' : 'FAIL', 'money', `two payments at once: ${two.map(t => t.status)}; paid ${v.paid_pkr} of ${total(v)}; rows ${rows.length}`);
  const fam = async id => (await S.from('students').select('family_id').eq('id', id).single()).data.family_id;
  const other = []; for (const o of open.slice(1)) if (o.student_id !== x.student_id && (!(await fam(o.student_id)) || (await fam(o.student_id)) !== (await fam(x.student_id)))) other.push(o);
  if (other.length) { r = await pay(other[0], { method: 'Online (1Link)', reference: ref }); L.log(r.status === 409 ? 'PASS' : 'FAIL', 'money', `1Link reference reused for another family: ${r.status} ${r.json?.error || ''}`); }
  else L.log('INFO', 'money', 'no second family with an unpaid voucher');
  await b.close();
})().catch(e => { console.error(e.message.split('\n')[0]); process.exit(1); });
