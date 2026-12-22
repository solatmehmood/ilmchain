// Step 6b: owner per-campus figures, screens (accountant, owner, parent, super admin) against raw rows. Read-only.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('recon2'); const S = L.serviceClient();
const all = async (t, m) => { const out = []; for (let i = 0; ; i += 1000) { let q = S.from(t).select('*').order('id').range(i, i + 999); q = m(q); const r = await q; if (r.error) throw new Error(t + ' ' + r.error.message); out.push(...r.data); if (r.data.length < 1000) return out; } };
const n = v => Number(v ?? 0), sum = (a, f) => a.reduce((s, x) => s + n(f(x)), 0), f = v => 'PKR ' + v.toLocaleString('en-US');
const total = c => Math.max(0, n(c.tuition_pkr) + n(c.activity_pkr) + n(c.computer_pkr) + n(c.fine_pkr) + sum(c.extra_charges || [], e => e.amount) - n(c.discount_amount_pkr)), bal = c => Math.max(0, total(c) - n(c.paid_pkr));
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date()), M = TODAY.slice(0, 7);
let bad = 0, count = 0; const eq = (name, got, want) => { count++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log('MISMATCH', name, 'got', JSON.stringify(got), 'want', JSON.stringify(want)); } else console.log('ok', name, JSON.stringify(want).slice(0, 80)); };
(async () => {
  const b = await L.launch();
  const read = async (ctx, p, must) => { const page = ctx.pages()[0]; await page.goto(g.app + p, { waitUntil: 'networkidle', timeout: 120000 }).catch(() => {}); await page.waitForFunction(m => (document.querySelector('#content')?.innerText || '').toLowerCase().includes(m), must.toLowerCase(), { timeout: 90000 }).catch(() => {}); await page.waitForTimeout(4000); return (await page.innerText('#content').catch(() => '')).replace(/\s+/g, ' '); };
  const has = (name, text, v) => eq(name, text.toLowerCase().includes(v.toLowerCase()) ? v : 'not on screen: ' + text.slice(0, 500), v);
  for (const slug of ['alhira', 'roshan']) {
    const s = (await S.from('schools').select('id').eq('slug', slug).single()).data.id, m = q => q.eq('school_id', s);
    const ch = await all('fee_challans', m), pay = await all('fee_payments', m);
    const octx = await U.session(b, slug, `${slug}-owner`); const o = (await L.api(octx, 'GET', '/api/executive/overview')).json;
    for (const c of o.campusStats) {
      const rows = ch.filter(x => x.campus_id === c.campus_id), month = rows.filter(x => x.billing_month === M), od = rows.filter(x => x.due_date < TODAY);
      eq(`${slug} ${c.campusName} billed/collected/overdue`, [c.billedPKR, c.collectedPKR, c.overduePKR], [sum(month, total), sum(month, x => x.paid_pkr), sum(od, bal)]);
      eq(`${slug} ${c.campusName} month history`, c.months.map(x => [x.m, x.billed, x.collected]), c.months.map(x => { const r = rows.filter(y => y.billing_month === x.m); return [x.m, sum(r, total), sum(r, y => y.paid_pkr)]; }));
      const at = async st => { let q = S.from('attendance').select('id', { count: 'exact', head: true }).eq('campus_id', c.campus_id); if (st) q = q.in('status', st); return (await q).count; };
      const marked = await at(), att = await at(['Present', 'Late']); eq(`${slug} ${c.campusName} attendance rows/pct`, [c.attendanceMarked, c.attendancePct], [marked, Math.round(att / marked * 1000) / 10]);
      const st = (await S.from('students').select('id', { count: 'exact', head: true }).eq('campus_id', c.campus_id).eq('is_active', true)).count; eq(`${slug} ${c.campusName} students`, c.studentsCount, st);
    }
    const text = await read(octx, '/executive', 'PKR'); const all_ = o.campusStats;
    fs.writeFileSync(path.join(L.OUT, 'logs', `recon-owner-screen-${slug}.txt`), text);
    has(`${slug} owner overview month collected`, text, f(sum(all_, c => c.collectedPKR)));
    const fin = await read(octx, '/executive/finance', 'PKR'); fs.writeFileSync(path.join(L.OUT, 'logs', `recon-owner-finance-${slug}.txt`), fin); await octx.close();
    // parent
    const pctx = await U.session(b, slug, `${slug}-fam1`); const me = (await S.from('profiles').select('id').eq('email', U.get(`${slug}-fam1`).email).single()).data.id;
    const kids = (await S.from('parent_students').select('student_id').eq('parent_id', me)).data.map(k => k.student_id);
    const rules = (await S.from('discount_rules').select('campus_id,late_fine_pkr').eq('school_id', s)).data;
    const ptext = await read(pctx, '/parent/fees', 'Amount Due'); fs.writeFileSync(path.join(L.OUT, 'logs', `recon-parent-screen-${slug}.txt`), ptext);
    const perKid = kids.map(k => { const c = ch.filter(x => x.student_id === k); const due = c.reduce((a, x) => a + bal(x) + (!n(x.fine_pkr) && bal(x) > 0 && x.due_date < TODAY ? n(rules.find(r => r.campus_id === x.campus_id)?.late_fine_pkr) : 0), 0); return [f(due), f(sum(pay.filter(p => p.student_id === k), p => p.amount_pkr))]; });
    eq(`${slug} parent amount due + paid (one of the children)`, perKid.some(([d, p]) => ptext.includes(d) && ptext.includes(p)) ? 'match' : `screen: ${ptext.slice(0, 450)} | expected per child ${JSON.stringify(perKid)}`, 'match');
    await pctx.close();
    if (slug === 'roshan') { const a = await U.session(b, slug, 'roshan-acct1'); const camp = (await S.from('profiles').select('campus_id').eq('email', U.get('roshan-acct1').email).single()).data.campus_id;
      const t = await read(a, '/accountant', 'Collected This Month'); const mine = pay.filter(p => p.campus_id === camp && p.paid_date.startsWith(M)), od = ch.filter(c => c.campus_id === camp && bal(c) > 0 && c.due_date < TODAY);
      has('roshan-acct1 collected this month', t, f(sum(mine, p => p.amount_pkr))); has('roshan-acct1 outstanding', t, f(sum(od, bal))); has('roshan-acct1 overdue vouchers', t, `${od.length} overdue voucher`); await a.close(); }
  }
  const sa = await L.newContext(b); await L.uiLogin(sa, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  const schools = (await S.from('schools').select('*')).data.filter(x => !x.deleted_at); const act = schools.filter(x => x.status === 'Active');
  const t = await read(sa, '/super-admin', 'PKR'); fs.writeFileSync(path.join(L.OUT, 'logs', 'recon-sa-screen.txt'), t);
  has('super admin active subscription value', t, f(sum(act, x => x.monthly_fee_pkr))); 
  await b.close(); console.log(`checks ${count}, mismatches ${bad}`);
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
