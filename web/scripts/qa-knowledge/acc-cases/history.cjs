// Six months of dummy money (Jul-Oct fees, Oct-Nov salaries) through the real APIs, so graphs have data. Run after seed.cjs + api.cjs/ui.cjs.
const { sb, must, state, session, api } = require('./lib.cjs');
const S = state(); const [C1] = S.campus;
(async () => {
  const { ctx } = await session(S.users.acct.email);
  const post = async (p, body) => { const r = await api(ctx, 'POST', p, body); if (r.status >= 300) console.log(p, r.status, JSON.stringify(r.json).slice(0, 150)); return r; };
  // students paid per month, out of 7
  for (const [m, paid] of [['2026-07', 7], ['2026-08', 5], ['2026-09', 3], ['2026-10', 6]]) {
    await post('/api/accountant/challans', { billing_month: m, due_date: `${m}-10`, class_name: 'all' });
    const ch = must(await sb.from('fee_challans').select('*').eq('school_id', S.school).eq('campus_id', C1).eq('billing_month', m).order('challan_no'), 'challans');
    // The API only dates payments today; the past date is set afterwards, straight in the database.
    for (const [i, c] of ch.slice(0, paid).entries()) {
      const r = await post('/api/accountant/payments', { challan_id: c.id, amount_pkr: c.tuition_pkr + c.activity_pkr + c.computer_pkr, method: i % 2 ? 'Online (1Link)' : 'Cash', apply_late_fine: false });
      if (r.status < 300) must(await sb.from('fee_payments').update({ paid_date: `${m}-0${5 + (i % 3)}` }).eq('school_id', S.school).eq('challan_id', c.id).select('id'), 'date');
    }
  }
  for (const m of ['2026-10', '2026-11']) {
    await post('/api/accountant/payroll', { payroll_month: m, role: 'teacher', use_attendance_deductions: true });
    const slips = must(await sb.from('payroll_slips').select('id').eq('school_id', S.school).eq('payroll_month', m), 'slips');
    if (m === '2026-10' && slips.length) for (const body of [...slips.map((s) => ({ id: s.id, status: 'Approved' })), { action: 'pay', ids: slips.map((s) => s.id), method: 'Cash', paid_date: '2026-10-28' }]) { const r = await api(ctx, 'PATCH', '/api/accountant/payroll', body); if (r.status >= 300) console.log('payroll', r.status, JSON.stringify(r.json).slice(0, 150)); }
  }
  console.log('history done'); process.exit(0);
})().catch((e) => { console.error('HISTORY FAIL', e.message); process.exit(1); });
