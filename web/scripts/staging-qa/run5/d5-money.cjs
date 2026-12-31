// School C fees (discount, two installments, double payment), a mark correction (restored), Export with a filter,
// reload and Back mid-form, and two pages on a slow connection.
const fs = require('fs'); const { L, logins, wait, shot, choose } = require('./common.cjs'); const g = L.guard('d5-money'); const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
const todo = (process.argv[2] || 'fees,marks,export,slow').split(',');
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const open = async (key, slug = 'crescent-model') => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const r = await L.uiLogin(c, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); return { c, ...r }; };
  const go = async (p, r) => { await p.goto(g.app + r, { waitUntil: 'networkidle', timeout: 60000 }); await wait(4000); };
  const C = (await s.from('schools').select('id').eq('slug', 'riverside-academy').single()).data;
  const challan = async name => { const st = (await s.from('students').select('id').eq('school_id', C.id).eq('full_name', name).single()).data; return (await s.from('fee_challans').select('*').eq('student_id', st.id).single()).data; };

  if (todo.includes('fees')) try {
    const a = await open('C_ACCT1', 'riverside-academy'); let c = await challan('Abdullah Raja');
    if (c.status === 'Unpaid') {
      const r = await L.api(a.c, 'PATCH', '/api/accountant/challans', { id: c.id, discount_type: 'Custom', discount_amount_pkr: 200, discount_reason: 'Approved by the principal', installments: [{ label: 'Installment 1', dueDate: '2027-01-06', amount: 1800 }, { label: 'Installment 2', dueDate: '2027-01-20', amount: 1800 }] });
      out(r.status === 200, 'd5-discount-plan', `3800 less 200, two parts: ${r.status} ${r.json?.error || ''}`);
      const pay = await L.api(a.c, 'POST', '/api/accountant/payments', { challan_id: c.id, amount_pkr: 1800, method: 'Cash' }); c = await challan('Abdullah Raja');
      out(pay.status === 201 && c.paid_pkr === 1800 && c.status !== 'Paid' && pay.json && (pay.json.remainingBalancePKR ?? pay.json.data?.remainingBalancePKR) === 1800, 'd5-installment', `part 1: ${pay.status}; paid ${c.paid_pkr}, status ${c.status}, discount ${c.discount_amount_pkr}`);
      const over = await L.api(a.c, 'POST', '/api/accountant/payments', { challan_id: c.id, amount_pkr: 5000, method: 'Cash' });
      out(over.status === 400, 'd5-overpay', `PKR 5,000 on a 1,800 balance: ${over.status} ${over.json?.error || ''}`);
    }
    const m = await challan('Amna Mirza');
    if (m.status === 'Unpaid') {
      const body = { challan_id: m.id, amount_pkr: 3800, method: 'Cash' };
      const both = await Promise.all([L.api(a.c, 'POST', '/api/accountant/payments', body), L.api(a.c, 'POST', '/api/accountant/payments', body)]);
      const rows = (await s.from('fee_payments').select('id').eq('challan_id', m.id)).data;
      out(rows.length === 1 && both.filter(x => x.status === 201).length === 1, 'd5-double-pay', `two requests at once: ${both.map(x => x.status).join(' and ')}; receipts ${rows.length}`);
    }
    await a.c.close();
  } catch (e) { out(false, 'd5-fees', e.message.slice(0, 300)); }

  if (todo.includes('marks')) try {
    const t = await open('A1_T1'); const st = (await s.from('students').select('id').eq('full_name', 'Ahmad Khan').single()).data;
    const row = async () => (await s.from('exam_marks').select('*').eq('student_id', st.id).eq('subject', 'Mathematics').eq('term', 'Final Term').single()).data;
    const was = await row(); const num = (m, extra) => ({ term: 'Final Term', subject: 'Mathematics', entries: [{ student_id: st.id, obtained_marks: m, total_marks: 100, written_marks: m - 12, practical_marks: 12, ...extra }] });
    try { const r = await L.api(t.c, 'POST', '/api/teacher/exam-marks', num(45)); const now = await row(); out(r.status < 300 && +now.obtained_marks === 45 && now.grade !== 'F', 'd5-mark-correct', `39 to 45: ${r.status} ${r.json?.error || ''}; stored ${now.obtained_marks} grade ${now.grade}`); }
    finally { await L.api(t.c, 'POST', '/api/teacher/exam-marks', num(+was.obtained_marks)); const back = await row(); L.log('INFO', 'd5-mark-correct', `back to ${back.obtained_marks} ${back.grade}`); }
    const bad = await L.api(t.c, 'POST', '/api/teacher/exam-marks', num(130)); out(bad.status === 400, 'd5-wrong-input', `130 of 100: ${bad.status} ${bad.json?.error || ''}`);
    await t.c.close();
  } catch (e) { out(false, 'd5-marks', e.message.slice(0, 300)); }

  if (todo.includes('export')) try {
    const a = await open('A_ADMIN1'); const p = a.page; const count = async () => (await s.from('students').select('id').eq('full_name', 'none')).data.length;
    await go(p, '/admin/students'); await p.locator('#content input[type=search], #content input[placeholder*="Search" i]').first().fill('Khan'); await wait(2000);
    const shown = await p.locator('#content table tbody tr').count();
    const dl = p.waitForEvent('download', { timeout: 15000 }); await p.locator('#content button', { hasText: /^\s*Export Students\s*$|^\s*Export\s*$/ }).first().click();
    const opts = p.locator('.drawer.open button.btn-primary'); if (await opts.count().catch(() => 0)) await opts.last().click();
    const lines = fs.readFileSync(await (await dl).path(), 'utf8').trim().split('\n'); const hit = lines.slice(1).filter(l => /khan/i.test(l)).length;
    out(lines.length - 1 === shown && hit === shown, 'd5-export-filter', `search "Khan": ${shown} rows on screen, ${lines.length - 1} in the file, ${hit} matching`);
    await go(p, '/admin/students'); const before = (await s.from('students').select('id', { count: 'exact', head: true })).count;
    await p.locator('#content button', { hasText: /Add Student/ }).first().click(); await wait(1200); await p.locator('.drawer.open input[type=text]:visible').first().fill('Zainab Iqbal');
    await p.reload({ waitUntil: 'networkidle' }); await wait(3000); await go(p, '/admin/attendance'); await p.goBack({ waitUntil: 'networkidle' }); await wait(3000);
    out(new URL(p.url()).pathname === '/admin/students' && (await s.from('students').select('id', { count: 'exact', head: true })).count === before && !a.errs.length, 'd5-reload-back', `reload mid-form and Back: at ${new URL(p.url()).pathname}, nothing saved; errors ${a.errs.length}`);
    await a.c.close();
  } catch (e) { out(false, 'd5-export', e.message.replace(/\s+/g, ' ').slice(0, 300)); }

  if (todo.includes('slow')) for (const [key, url] of [['A1_P1', '/parent'], ['A_ADMIN1', '/admin/students'], ['A_OWNER', '/owner'], ['A_ACCT1', '/accountant/challans'], ['A1_T1', '/teacher']]) try {
    const a = await open(key); const p = a.page; const cdp = await a.c.newCDPSession(p);
    await a.c.unroute('**/*'); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 50000, uploadThroughput: 50000 });
    const at = Date.now(); await p.goto(g.app + url, { waitUntil: 'networkidle', timeout: 120000 }); await wait(3000); const t = await p.locator('#content').innerText(); await shot(p, `d5-slow-${key}`);
    out(t.length > 100 && !/Could Not Load/i.test(t), 'd5-slow', `${url} at 400 ms / 400 kbps: ${Math.round((Date.now() - at) / 1000)} s, ${a.errs.length} console errors`); await a.c.close();
  } catch (e) { out(false, 'd5-slow', `${url}: ${e.message.split('\n')[0]}`); }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
