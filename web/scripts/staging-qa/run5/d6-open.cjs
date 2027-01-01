// Staging check of fix/open-items: salaries by paid date, sibling reference, dropped/hung reads, sign-in, every page.
const fs = require('fs'), path = require('path'); const { L, logins, wait } = require('./common.cjs'); const g = L.guard('d6-open'); const out = (ok, m) => L.log(ok ? 'PASS' : 'FAIL', 'd6-open', m);
(async () => {
  const b = await L.launch(), s = L.serviceClient(), u = logins();
  const open = async k => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const sa = k === 'SA'; const r = await L.uiLogin(c, sa ? '/login' : '/crescent-model/login', sa ? L.env.STAGING_SA_EMAIL : u[k + '_EMAIL'], sa ? L.env.STAGING_SA_PASSWORD : u[k + '_PW']); return { c, ...r }; };
  const me = (await s.from('profiles').select('school_id,campus_id').eq('email', u.A_ACCT1_EMAIL).single()).data;
  const ow = await open('A_OWNER');
  const slips = (await s.from('payroll_slips').select('status,paid_date,payroll_month,net_payable_pkr').eq('school_id', me.school_id)).data;
  const want = {}; for (const x of slips.filter(x => x.status === 'Paid')) { const m = (x.paid_date || x.payroll_month).slice(0, 7); want[m] = (want[m] || 0) + x.net_payable_pkr; }
  const srt = o => JSON.stringify(Object.entries(o).sort()); let got;
  for (let i = 0; i < 40; i++) { const j = (await L.api(ow.c, 'GET', '/api/executive/expenses')).json; got = {}; for (const p of j.payroll || []) got[p.month] = (got[p.month] || 0) + p.amount; if (srt(got) === srt(want)) break; await wait(30000); }
  out(srt(got) === srt(want), `salaries by payment month ${srt(got)}, database ${srt(want)}`); if (srt(got) !== srt(want)) process.exit(1);
  await ow.page.goto(g.app + '/owner/finance', { waitUntil: 'networkidle' }); await wait(6000); let t = (await ow.page.locator('#content').innerText()).replace(/\s+/g, ' '); out(t.includes(`salaries paid PKR ${(want['2027-01'] || 0).toLocaleString('en-US')}`), `Finance: ${(t.match(/Net Surplus.{0,130}/i) || [''])[0]}`);
  // Siblings sharing one transfer.
  const ac = await open('A_ACCT1'); const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
  const ch = (await s.from('fee_challans').select('*').eq('school_id', me.school_id).order('billing_month')).data;
  const due = c => c.tuition_pkr + c.activity_pkr + c.computer_pkr - c.discount_amount_pkr + c.fine_pkr + (c.extra_charges || []).reduce((a, e) => a + (e.amount || e.amountPKR || e.amount_pkr || 0), 0) - c.paid_pkr;
  const open1 = {}; for (const c of ch.filter(c => due(c) > 0 && c.campus_id === me.campus_id)) (open1[c.student_id] ||= []).push(c);
  const links = (await s.from('parent_students').select('parent_id,student_id').eq('school_id', me.school_id)).data; const byP = {}; for (const l of links) (byP[l.parent_id] ||= []).push(l.student_id);
  const pair = Object.values(byP).map(k => k.filter(id => open1[id])).find(k => k.length >= 2);
  const other = Object.keys(open1).find(id => !(pair || []).includes(id) && !links.some(l => l.student_id === id && (byP[l.parent_id] || []).some(x => (pair || []).includes(x))));
  const pay = (c, ref) => L.api(ac.c, 'POST', '/api/accountant/payments', { challan_id: c.id, amount_pkr: due(c), method: 'Online (1Link)', paid_date: today, reference: ref, apply_late_fine: false });
  if (pair && other) { const ref = '1LINK-' + today.replace(/-/g, '') + '-8852'; const a1 = await pay(open1[pair[0]][0], ref), a2 = await pay(open1[pair[1]][0], ref), a3 = await pay(open1[other][0], ref);
    out(a1.status === 201 && a2.status === 201 && a3.status === 409, `siblings ${a1.status} ${a2.status} ${a2.json?.error || ''}; unrelated ${a3.status} ${a3.json?.error || ''}`); }
  else L.log('INFO', 'd6-open', `no two siblings with unpaid vouchers on this campus (pair ${!!pair})`);
  // Dropped and hung reads (parent).
  const pa = await open('A1_P1'); const p = pa.page;
  const state = async () => { const x = (await p.locator('#content').innerText().catch(() => '')).trim(); return await p.locator('[aria-busy=true]').count() ? 'skeleton' : /Could Not Load/.test(x) ? 'try-again' : x.length > 40 ? 'loaded' : 'empty'; };
  for (const [name, url, times, act, expect] of [['read drops once', '**/api/parent/children', 1, r => r.abort('failed'), 'loaded'], ['read answers 503 once', '**/api/parent/children', 1, r => r.fulfill({ status: 503, body: '{}' }), 'loaded'], ['read never answers', '**/api/parent/children', 99, () => {}, 'try-again'], ['profile request fails', '**/rest/v1/profiles*', 99, r => r.abort('failed'), 'loaded'], ['profile request hangs', '**/rest/v1/profiles*', 99, () => {}, 'loaded'], ['session check hangs', '**/auth/v1/user*', 99, () => {}, 'loaded']]) {
    let n = 0; const h = r => (n++ < times ? act(r) : r.fallback()); await p.route(url, h); await p.goto(g.app + '/parent/online', { waitUntil: 'domcontentloaded' }); const t0 = Date.now(); await wait(8000);
    let st = await state(); while ((st === 'skeleton' || st === 'empty') && Date.now() - t0 < 75000) { await wait(3000); st = await state(); }
    out(st === expect && n > 0, `${name}: ${st} after ${Math.round((Date.now() - t0) / 1000)}s`); await p.unroute(url, h); }
  const c2 = await L.newContext(b); const q = await c2.newPage(); await q.route('**/rest/v1/profiles*', r => r.abort('failed')); await q.goto(g.app + '/crescent-model/login', { waitUntil: 'networkidle' }); await wait(2000);
  await q.fill('input[type=email]', u.A1_P1_EMAIL); await q.fill('input[type=password]', u.A1_P1_PW); await q.keyboard.press('Enter'); await wait(9000); out(/Could not reach the server/.test(await q.locator('body').innerText()), 'sign-in with the profile request failing shows the message');
  // Every page of every role.
  for (const [k, role] of [['SA', 'super-admin'], ['A_OWNER', 'owner'], ['A_ADMIN1', 'admin'], ['A_ACCT1', 'accountant'], ['A1_T1', 'teacher'], ['A1_P1', 'parent']]) {
    try { const x = await open(k); const bad = []; const dirs = ['', ...fs.readdirSync(path.join(L.WEB, 'src/app/(portal)', role), { withFileTypes: true }).filter(d => d.isDirectory() && !/\[/.test(d.name)).map(d => '/' + d.name)];
      for (const d of dirs) { await x.page.goto(`${g.app}/${role}${d}`, { waitUntil: 'domcontentloaded' }); await wait(5000); const tx = await x.page.locator('#content').innerText().catch(() => ''); if (tx.length < 40 || /Could Not Load/i.test(tx)) bad.push(d || '/'); }
      out(!bad.length && !x.errs.length, `${role}: ${dirs.length} pages${bad.length ? '; empty: ' + bad : ''}${x.errs.length ? '; console: ' + [...new Set(x.errs)].slice(0, 3).join(' | ') : ''}`); await x.c.close();
    } catch (e) { out(false, `${role}: ${e.message.split('\n')[0].slice(0, 200)}`); }
  }
  await b.close(); process.exit(0);
})().catch(e => { console.log('ERR', e.message.slice(0, 300)); process.exit(1); });
