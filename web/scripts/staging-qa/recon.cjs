// Step 6: money reconciliation. Raw rows (service role, paged) -> integrity rules and expected figures -> compared with each role's API. Read-only.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('recon'); const S = L.serviceClient();
const all = async (t, sel, m) => { const out = []; for (let i = 0; ; i += 1000) { const r = await S.from(t).select(sel || '*').match(m).order('id').range(i, i + 999); if (r.error) throw new Error(t + ' ' + r.error.message); out.push(...r.data); if (r.data.length < 1000) return out; } };
const n = v => Number(v ?? 0); const sum = (a, f) => a.reduce((s, x) => s + n(f(x)), 0);
const total = c => Math.max(0, n(c.tuition_pkr) + n(c.activity_pkr) + n(c.computer_pkr) + n(c.fine_pkr) + sum(c.extra_charges || [], e => e.amount) - n(c.discount_amount_pkr));
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date()), M = TODAY.slice(0, 7);
const out = { checks: [], bad: 0 }; const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); out.checks.push({ name, got, want, ok }); if (!ok) { out.bad++; console.log('MISMATCH', name, 'got', JSON.stringify(got), 'want', JSON.stringify(want)); } };
(async () => {
  const data = {};
  for (const slug of ['alhira', 'roshan']) {
    const s = (await S.from('schools').select('*').eq('slug', slug).single()).data, m = { school_id: s.id };
    const d = data[slug] = { s, campuses: await all('campuses', '*', m), ch: await all('fee_challans', '*', m), pay: await all('fee_payments', '*', m), slips: await all('payroll_slips', '*', m), exp: await all('expenses', '*', m) };
    const byCh = {}; for (const p of d.pay) (byCh[p.challan_id] ||= []).push(p);
    eq(`${slug} challan paid_pkr = sum of receipts (count off)`, d.ch.filter(c => n(c.paid_pkr) !== sum(byCh[c.id] || [], p => p.amount_pkr)).map(c => c.challan_no).slice(0, 10), []);
    eq(`${slug} over-paid challans`, d.ch.filter(c => n(c.paid_pkr) > total(c)).map(c => c.challan_no).slice(0, 10), []);
    eq(`${slug} negative or fractional money`, [...d.ch.filter(c => [c.tuition_pkr, c.discount_amount_pkr, c.fine_pkr, c.paid_pkr].some(v => n(v) < 0 || !Number.isInteger(n(v)))), ...d.pay.filter(p => n(p.amount_pkr) <= 0 || !Number.isInteger(n(p.amount_pkr)))].length, 0);
    eq(`${slug} duplicate receipt numbers`, d.pay.length - new Set(d.pay.map(p => p.receipt_no)).size, 0);
    eq(`${slug} duplicate challan numbers`, d.ch.length - new Set(d.ch.map(c => c.challan_no)).size, 0);
    eq(`${slug} payment campus differs from challan`, d.pay.filter(p => d.ch.find(c => c.id === p.challan_id)?.campus_id !== p.campus_id).length, 0);
    const st = c => n(c.paid_pkr) >= total(c) ? 'Paid' : n(c.paid_pkr) > 0 ? 'Partial' : c.due_date < TODAY ? 'Overdue' : 'Unpaid';
    const stale = {}; for (const c of d.ch) if (c.status !== st(c)) stale[`${c.status}->${st(c)}`] = (stale[`${c.status}->${st(c)}`] || 0) + 1; console.log('info', slug, 'stored status differs from derived:', JSON.stringify(stale));
    eq(`${slug} payslip net = base+allow+bonus-attendance-other`, d.slips.filter(x => n(x.net_payable_pkr) !== n(x.base_salary_pkr) + n(x.allowances_pkr) + n(x.bonus_pkr) - n(x.attendance_deduction_pkr) - n(x.other_deduction_pkr)).map(x => x.slip_no), []);
    eq(`${slug} duplicate payslip staff+month`, d.slips.length - new Set(d.slips.map(x => x.staff_id + x.payroll_month)).size, 0);
    console.log('info', slug, 'attendance deduction off base/working_days x absent:', d.slips.filter(x => x.working_days && Math.abs(n(x.attendance_deduction_pkr) - n(x.base_salary_pkr) / x.working_days * n(x.absent_days)) > 1).length, 'of', d.slips.length);
    console.log('info', slug, `challans ${d.ch.length} receipts ${d.pay.length} billed ${sum(d.ch, total)} collected ${sum(d.pay, p => p.amount_pkr)} expenses ${sum(d.exp, e => e.amount_pkr)}`);
  }
  const b = await L.launch(); const get = async (ctx, p) => { const r = await L.api(ctx, 'GET', p); if (r.status !== 200) throw new Error(`${p} ${r.status} ${JSON.stringify(r.json).slice(0, 150)}`); return r.json; };
  for (const slug of ['alhira', 'roshan']) {
    const d = data[slug];
    for (const tag of [`${slug}-acct1`, ...(slug === 'roshan' ? ['roshan-acct2'] : [])]) {
      const ctx = await U.session(b, slug, tag); const email = U.get(tag).email; const camp = (await S.from('profiles').select('campus_id').eq('email', email).single()).data.campus_id;
      const pay = (await get(ctx, '/api/accountant/payments')).payments, mine = d.pay.filter(p => p.campus_id === camp);
      eq(`${tag} payments API count/sum`, [pay.length, sum(pay, p => p.amount_pkr)], [mine.length, sum(mine, p => p.amount_pkr)]);
      const cj = await get(ctx, '/api/accountant/challans'), ch = cj.challans, mc = d.ch.filter(c => c.campus_id === camp);
      eq(`${tag} challans API count/billed/paid`, [ch.length, sum(ch, total), sum(ch, c => c.paid_pkr)], [mc.length, sum(mc, total), sum(mc, c => c.paid_pkr)]);
      const pr = await get(ctx, '/api/accountant/payroll'), slips = pr.slips || pr.payroll || [], ms = d.slips.filter(x => x.campus_id === camp);
      eq(`${tag} payroll API count/net`, [slips.length, sum(slips, x => x.net_payable_pkr)], [ms.length, sum(ms, x => x.net_payable_pkr)]);
      // screen cards
      const page = ctx.pages()[0]; await page.goto(L.guard('r').app + '/accountant', { waitUntil: 'networkidle', timeout: 120000 }); await page.getByText('Collected This Month').waitFor({ timeout: 90000 }).catch(() => {}); await page.waitForTimeout(3000);
      const text = (await page.innerText('#content')).replace(/\s+/g, ' ');
      const monthPays = mine.filter(p => p.paid_date.startsWith(M)), month = mc.filter(c => c.billing_month === M), od = mc.filter(c => total(c) - n(c.paid_pkr) > 0 && c.due_date < TODAY);
      const billed = sum(month, total), got = sum(month, c => Math.min(n(c.paid_pkr), total(c))), f = v => 'PKR ' + v.toLocaleString('en-US');
      const want = { collectedMonth: f(sum(monthPays, p => p.amount_pkr)), receipts: `${monthPays.length} payment`, outstanding: f(sum(od, c => total(c) - n(c.paid_pkr))), overdueVouchers: `${od.length} overdue voucher`, rate: `${billed ? Math.round(got / billed * 100) : 0}%`, monthBilled: f(billed), overdueStudents: `Overdue Students ${new Set(od.map(c => c.student_id)).size}` };
      for (const [k, v] of Object.entries(want)) eq(`${tag} screen ${k}`, text.toLowerCase().includes(v.toLowerCase()) ? v : text.slice(text.indexOf('Export'), text.indexOf('Export') + 420), v);
      await ctx.close();
    }
    const ctx = await U.session(b, slug, `${slug}-owner`); const o = await get(ctx, '/api/executive/overview'); fs.writeFileSync(path.join(L.OUT, 'logs', `recon-overview-${slug}.json`), JSON.stringify(o, null, 1));
    console.log('info', slug, 'overview keys', Object.keys(o).join(), JSON.stringify(o.totals || o.stats || o.summary || {}).slice(0, 300), JSON.stringify((o.campuses || o.campusStats || [])[0]).slice(0, 700));
    await ctx.close();
  }
  await b.close(); fs.writeFileSync(path.join(L.OUT, 'logs', 'recon.json'), JSON.stringify(out, null, 1)); console.log(`checks ${out.checks.length}, mismatches ${out.bad}`);
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
