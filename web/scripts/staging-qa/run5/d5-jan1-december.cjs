// 1 Jan: one unpaid December voucher paid today (School B), then January payroll opened (read only).
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d5jan-dec');
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page: p, errs } = await L.uiLogin(c, '/margalla-heights/login', u.B_ACCT1_EMAIL, u.B_ACCT1_PW);
  const campus = (await s.from('profiles').select('campus_id').eq('email', u.B_ACCT1_EMAIL).single()).data.campus_id;
  const dec = async () => (await s.from('fee_challans').select('*').eq('campus_id', campus).eq('billing_month', '2026-12').eq('status', 'Unpaid').order('challan_no').limit(1).single()).data;
  const v = await dec(); const amount = v.tuition_pkr + v.activity_pkr + v.computer_pkr + (v.extra_charges || []).reduce((a, e) => a + (e.amount || e.amount_pkr || 0), 0) - v.discount_amount_pkr + v.fine_pkr - v.paid_pkr;
  const r = await L.api(c, 'POST', '/api/accountant/payments', { challan_id: v.id, amount_pkr: amount, method: 'Cash' });
  const now = (await s.from('fee_challans').select('status,billing_month,paid_pkr').eq('id', v.id).single()).data;
  const pay = (await s.from('fee_payments').select('paid_date,receipt_no').eq('challan_id', v.id).single()).data;
  L.log(r.status === 201 && now.status === 'Paid' && pay.paid_date === '2027-01-01' ? 'PASS' : 'FAIL', 'd5jan-dec', `${r.status} ${v.challan_no} PKR ${amount}: ${JSON.stringify(now)} ${JSON.stringify(pay)}`);
  for (const [url, name] of [['/accountant', 'overview'], ['/accountant/collections', 'collections'], ['/accountant/payroll', 'payroll']]) {
    await p.goto(g.app + url, { waitUntil: 'networkidle' }); await wait(5000); await shot(p, `d5jan-dec-${name}`);
    L.log('INFO', 'd5jan-dec', `${url}: ${(await p.locator('#content').innerText()).replace(/\s+/g, ' ').slice(0, 450)}`);
  }
  const o = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page: q } = await L.uiLogin(o, '/margalla-heights/login', u.B_OWNER_EMAIL, u.B_OWNER_PW);
  for (const url of ['/owner', '/owner/finance']) { await q.goto(g.app + url, { waitUntil: 'networkidle' }); await wait(5000); await shot(q, 'd5jan-dec' + url.replace(/\//g, '-')); L.log('INFO', 'd5jan-dec', `B ${url}: ${(await q.locator('#content').innerText()).replace(/\s+/g, ' ').slice(0, 500)}`); }
  const a = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page: t } = await L.uiLogin(a, '/margalla-heights/login', u.B_ADMIN1_EMAIL, u.B_ADMIN1_PW);
  for (const url of ['/admin', '/admin/attendance', '/admin/complaints']) { await t.goto(g.app + url, { waitUntil: 'networkidle' }); await wait(5000); await shot(t, 'd5jan-dec' + url.replace(/\//g, '-')); L.log('INFO', 'd5jan-dec', `B ${url}: ${(await t.locator('#content').innerText()).replace(/\s+/g, ' ').slice(0, 450)}`); }
  if (errs.length) L.log('FAIL', 'd5jan-dec', errs[0]);
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
