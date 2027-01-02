// Staging, read only: proof endpoints answer, and the accountant's outstanding figure matches the database.
require('./run5/common.cjs'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('post-deploy'); const S = L.serviceClient();
const ok = (c, n, t) => L.log(c ? 'PASS' : 'FAIL', n, t);
const SLUG = process.env.SLUG || 'green-valley', TAG = process.env.TAG || 'D_ACCT1'; // accountant whose figures are compared
(async () => {
  const b = await L.launch();
  const parent = await U.session(b, 'green-valley', 'D1_P1'), acct = await U.session(b, SLUG, TAG);
  let r = await L.api(parent, 'GET', '/api/parent/payment-proof'); ok(r.status === 200 && Array.isArray(r.json?.proofs), 'proof', `parent list ${r.status}`);
  r = await L.api(acct, 'GET', '/api/accountant/payment-proofs'); ok(r.status === 200 && Array.isArray(r.json?.proofs), 'proof', `accountant list ${r.status}`);
  const p = await acct.newPage(); const t0 = Date.now(); await p.goto(g.app + '/accountant/defaulters', { waitUntil: 'networkidle', timeout: 90000 }); console.log('loaded in', Date.now() - t0, 'ms'); await p.waitForTimeout(6000);
  console.log('screen:', (await p.locator('#content').innerText()).replace(/\s+/g, ' ').slice(0, 260));
  const me = (await S.from('profiles').select('campus_id').eq('email', U.get(TAG).email).single()).data;
  const rows = []; for (let i = 0; ; i += 1000) { const d = (await S.from('fee_challans').select('*').eq('campus_id', me.campus_id).order('id').range(i, i + 999)).data; rows.push(...d); if (d.length < 1000) break; }
  const late = (await S.from('discount_rules').select('late_fine_pkr').eq('campus_id', me.campus_id).maybeSingle()).data?.late_fine_pkr || 0;
  const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  let total = 0; const who = new Set();
  for (const c of rows) {
    const net = Number(c.tuition_pkr) + Number(c.activity_pkr) + Number(c.computer_pkr) + Number(c.fine_pkr) + (c.extra_charges || []).reduce((a, e) => a + Number(e.amount || 0), 0) - Number(c.discount_amount_pkr);
    const bal = net - Number(c.paid_pkr); let due = c.due_date;
    if (c.installments?.length) { let paid = Number(c.paid_pkr); for (const x of c.installments) { paid -= Number(x.amount); if (paid < 0) { due = x.dueDate; break; } } }
    if (bal > 0 && due < today) { total += bal + (Number(c.fine_pkr) ? 0 : Number(late)); who.add(c.student_id); }
  }
  console.log(`database: overdue PKR ${total.toLocaleString('en-US')}, ${who.size} students, ${rows.length} vouchers`);
  await b.close();
})().catch((e) => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
