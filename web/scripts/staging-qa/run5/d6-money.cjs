// Staging check: received money by payment date (Collections, Owner) and one use per 1Link reference (School A).
const { L, logins, wait } = require('./common.cjs'); const g = L.guard('d6-money'); const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd6-money', m);
(async () => {
  const b = await L.launch(), s = L.serviceClient(), u = logins();
  const open = async k => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(c, '/crescent-model/login', u[k + '_EMAIL'], u[k + '_PW']); return { c, ...r }; };
  const ow = await open('A_OWNER'); let dep = false;
  for (let i = 0; i < 40 && !dep; i++) { dep = !!(await L.api(ow.c, 'GET', '/api/executive/expenses')).json?.received; if (!dep) await wait(30000); }
  out(dep, 'new build live'); if (!dep) process.exit(1);
  const me = (await s.from('profiles').select('school_id,campus_id').eq('email', u.A_ACCT1_EMAIL).single()).data; const ac = await open('A_ACCT1');
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
  const ch = (await s.from('fee_challans').select('*').eq('campus_id', me.campus_id).order('billing_month')).data;
  const due = c => c.tuition_pkr + c.activity_pkr + c.computer_pkr - c.discount_amount_pkr + c.fine_pkr + (c.extra_charges || []).reduce((a, e) => a + (e.amount || e.amountPKR || e.amount_pkr || 0), 0) - c.paid_pkr;
  const by = {}; for (const c of ch.filter(x => due(x) > 0)) (by[c.student_id] ||= []).push(c);
  const pay = (c, ref) => L.api(ac.c, 'POST', '/api/accountant/payments', { challan_id: c.id, amount_pkr: due(c), method: 'Online (1Link)', paid_date: today, reference: ref, apply_late_fine: false });
  const two = Object.values(by).find(x => x.length >= 2), others = Object.values(by).filter(x => x !== two);
  const count = async () => (await s.from('fee_payments').select('id', { count: 'exact', head: true }).eq('school_id', me.school_id)).count;
  let n = await count(); let r = await pay(others[0][0], '1link-01jan-4101');
  out(r.status === 409 && await count() === n, `old reference: ${r.status} ${r.json?.error}`);
  if (two) { const ref = '1LINK-' + today.replace(/-/g, '') + '-7741'; const a = await pay(two[0], ref), c = await pay(two[1], ref); out(a.status === 201 && c.status === 201, `two months, one reference: ${a.status} ${c.status} ${a.json?.error || c.json?.error || ''}`);
    n = await count(); r = await pay(others[0][0], ref); out(r.status === 409 && await count() === n, `same reference, another student: ${r.status} ${r.json?.error}`); }
  else L.log('INFO', 'd6-money', 'no student with two unpaid months');
  const pays = (await s.from('fee_payments').select('campus_id,amount_pkr,paid_date').eq('school_id', me.school_id)).data.filter(p => p.paid_date.startsWith(today.slice(0, 7)));
  const nf = x => 'PKR ' + x.toLocaleString('en-US'); const sum = a => a.reduce((t, p) => t + p.amount_pkr, 0);
  const see = async (p, route) => { await p.goto(g.app + route, { waitUntil: 'networkidle', timeout: 60000 }); await wait(6000); return (await p.locator('#content').innerText()).replace(/\s+/g, ' '); };
  let t = await see(ac.page, '/accountant/collections'); const mine = sum(pays.filter(p => p.campus_id === me.campus_id)); out(t.includes(`Collected ${nf(mine)}`) && t.includes('Payments dated'), `Collections ${nf(mine)}: ${t.slice(t.indexOf('Total Billed'), t.indexOf('Total Billed') + 200)}`);
  for (const route of ['/owner', '/owner/finance']) { t = await see(ow.page, route); out(t.includes(`Received ${nf(sum(pays))} minus`), `${route} received ${nf(sum(pays))}: ${(t.match(/Net Surplus.{0,130}/i) || [''])[0]}`); }
  console.log('console errors', [...new Set([...ac.errs, ...ow.errs])].slice(0, 5)); await b.close(); process.exit(0);
})().catch(e => { console.log('ERR', e.message.slice(0, 300)); process.exit(1); });
