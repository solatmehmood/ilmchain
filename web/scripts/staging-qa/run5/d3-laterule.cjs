// Late-days rule (every 3 late days cut 1 day): a second teacher is late 28-30 Dec, then December payroll is generated.
const { L, logins } = require('./common.cjs'); const g = L.guard('d3-laterule'); const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd3-laterule', m);
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const open = async key => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']); return c; };
  const t = (await s.from('profiles').select('id,full_name,campus_id').eq('email', u.A1_T2_EMAIL).single()).data;
  if ((await s.from('payroll_slips').select('id').eq('staff_id', t.id)).data.length) throw new Error('slip already exists for ' + t.full_name);
  const admin = await open('A_ADMIN1');
  for (const date of ['2026-12-28', '2026-12-29', '2026-12-30']) {
    const r = await L.api(admin, 'POST', '/api/admin/staff-attendance', { date, entries: [{ staff_id: t.id, status: 'L' }] });
    out(r.status === 200, `${t.full_name} late ${date}: ${r.status} ${r.json?.error || ''}`);
  }
  const acct = await open('A_ACCT1');
  const sal = await L.api(acct, 'PATCH', '/api/accountant/payroll/salaries', { staff_id: t.id, base_salary_pkr: 39000, allowances_pkr: 2000, default_deduction_pkr: 0, working_days_per_month: 26 });
  out(sal.status === 200, `salary 39000: ${sal.status} ${sal.json?.error || ''}`);
  const gen = await L.api(acct, 'POST', '/api/accountant/payroll', { payroll_month: '2026-12' });
  const slips = (await s.from('payroll_slips').select('staff_id,absent_days,attendance_deduction_pkr,deduction_note,net_payable_pkr,status').eq('campus_id', t.campus_id)).data;
  const mine = slips.find(x => x.staff_id === t.id);
  out(gen.status < 300 && mine?.attendance_deduction_pkr === 1500 && mine.net_payable_pkr === 39500, `generate ${gen.status} ${gen.json?.error || ''}; slip ${JSON.stringify(mine)}; campus slips ${slips.length}`);
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
