// Day 5: complete final result and report card, Teacher export, School C unpaid lockout and return, late fine, promotion recommendations.
const fs = require('fs'); const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d5-final'); const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
const todo = (process.argv[2] || 'card,texport,lock,fine,recommend').split(',');
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const open = async (key, slug = 'riverside-academy') => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 }, acceptDownloads: true }); const r = key === 'SA' ? await L.uiLogin(c, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD) : await L.uiLogin(c, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); return { c, ...r }; };
  const go = async (p, r) => { await p.goto(g.app + r, { waitUntil: 'networkidle', timeout: 60000 }); await wait(4000); };
  const text = async p => (await p.locator('#content').innerText()).replace(/\s+/g, ' ');
  const step = async (n, fn) => { if (todo.includes(n)) try { await fn(); } catch (e) { out(false, 'd5-' + n, e.message.replace(/\s+/g, ' ').slice(0, 300)); } };
  const C = (await s.from('schools').select('id,name,status,next_invoice_date,billing_cycle').eq('slug', 'riverside-academy').single()).data;

  await step('card', async () => {
    const t = await open('A1_T1', 'crescent-model'); const st = (await s.from('students').select('id').eq('full_name', 'Ahmad Khan').single()).data;
    const r = await L.api(t.c, 'POST', '/api/teacher/exam-marks', { term: 'Final Term', subject: 'Urdu', entries: [{ student_id: st.id, obtained_marks: 72, total_marks: 100, written_marks: 60, practical_marks: 12 }] }); out(r.status < 300, 'd5-card', `Urdu 72 entered: ${r.status} ${r.json?.error || ''}`);
    const a = await open('A1_P1', 'crescent-model'); await go(a.page, '/parent/report-card'); await a.page.locator('#content button', { hasText: /^\s*Final Term\s*$/ }).first().click(); await wait(2500); await shot(a.page, 'd5-report-card');
    const t2 = await text(a.page); out(/151 \/ 300/.test(t2) && /3 of 3 subjects/.test(t2) && !/Incomplete/.test(t2), 'd5-card', t2.slice(0, 600));
  });
  await step('texport', async () => {
    const t = await open('A1_T1', 'crescent-model'); const p = t.page; await go(p, '/teacher/attendance');
    await p.locator('#content input[type=search]:visible, #content input[placeholder*="Search" i]:visible').first().fill('Khan'); await wait(2500); const shown = await p.locator('#content table tbody tr:visible').count();
    await p.locator('#content button:visible', { hasText: /^\s*Export\s*$/ }).first().click(); await wait(1500); await shot(p, 'd5-teacher-export');
    const dl = p.waitForEvent('download', { timeout: 15000 }); const opts = p.locator('.drawer.open button.btn-primary:visible'); if (await opts.count()) await opts.last().click();
    const lines = fs.readFileSync(await (await dl).path(), 'utf8').trim().split('\n'); const hit = lines.slice(1).filter(l => /Khan/.test(l)).length;
    out(lines.length - 1 === shown && hit === shown, 'd5-texport', `search "Khan": ${shown} on screen, ${lines.length - 1} in file, ${hit} matching; ${lines[0].slice(0, 100)}`);
  });
  await step('lock', async () => {
    const sa = await open('SA'); const url = `/api/super-admin/schools/${C.id}`; const due = async d => { const r = await s.from('schools').update({ next_invoice_date: d }).eq('id', C.id); if (r.error) throw r.error; };
    const day = n => new Date(Date.now() + 5 * 3600e3 - n * 86400e3).toISOString().slice(0, 10);
    const before = await open('C_ACCT1');
    try {
      await due(day(5)); await wait(50000); const g1 = await open('C_ACCT1'); await go(g1.page, '/accountant'); await shot(g1.page, 'd5-grace');
      out(new URL(g1.page.url()).pathname === '/accountant', 'd5-lock', `5 days unpaid: still signs in; banner ${JSON.stringify((await g1.page.locator('body').innerText()).split('\n').filter(x => /payment|overdue|signed out/i.test(x)).slice(0, 2))}`);
      await due(day(6)); await wait(50000);
      const open6 = await L.api(before.c, 'GET', '/api/accountant/challans'); out(open6.status === 401 || open6.status === 403, 'd5-lock', `6 days: open session API ${open6.status} ${open6.json?.error || ''}`);
      const c = await L.newContext(b); const p = await c.newPage(); await p.goto(g.app + '/riverside-academy/login', { waitUntil: 'networkidle' }); await p.fill('input[type=email]', u.C_ACCT1_EMAIL); await p.fill('input[type=password]', u.C_ACCT1_PW); await p.keyboard.press('Enter'); await wait(8000); await shot(p, 'd5-locked');
      out(/login/.test(p.url()), 'd5-lock', `6 days: sign-in at ${new URL(p.url()).pathname}: ${(await p.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 250)}`);
      const base = { action: 'mark_paid', due: day(6), amount_pkr: 18000, method: 'Cash', reference: '', paid_on: day(0) };
      const bad = await L.api(sa.c, 'POST', url, { ...base, proof: 'data:text/html;base64,PGI+aGk8L2I+' }); out(bad.status === 400, 'd5-lock', `payment screenshot that is a text file: ${bad.status} ${bad.json?.error || ''}`);
      const paid = await L.api(sa.c, 'POST', url, base); out(paid.status === 200, 'd5-lock', `Mark Paid: ${paid.status} ${paid.json?.error || ''}`); await wait(50000);
      const back = await open('C_ACCT1'); out(new URL(back.page.url()).pathname === '/accountant', 'd5-lock', `after payment: ${new URL(back.page.url()).pathname}`);
    } finally { await due(C.next_invoice_date); L.log('INFO', 'd5-lock', `due date back to ${C.next_invoice_date}`); }
  });
  await step('fine', async () => {
    const k = await open('C_ACCT1'); const st = (await s.from('students').select('id').eq('school_id', C.id).eq('full_name', 'Talha Dar').single()).data; const ch = (await s.from('fee_challans').select('*').eq('student_id', st.id).single()).data;
    await go(k.page, '/accountant/challans'); await k.page.getByText('Class Two-A', { exact: true }).first().click(); await wait(2500);
    const row = (await k.page.locator('#content tr', { hasText: 'Talha Dar' }).first().innerText()).replace(/\s+/g, ' '); await shot(k.page, 'd5-late-fine');
    L.log('INFO', 'd5-fine', `due ${ch.due_date}, stored fine ${ch.fine_pkr}; row: ${row}`); await k.page.locator('#content tr', { hasText: 'Talha Dar' }).first().getByRole('button', { name: /Collect/ }).click(); await wait(3000); const dr = (await k.page.locator('.drawer.open').innerText()).replace(/\s+/g, ' '); out(/4,300/.test(dr) && /Late fine/.test(dr), 'd5-fine', dr.slice(0, 250));
  });
  await step('recommend', async () => {
    const t = await open('C1_T1'); const kids = (await s.from('students').select('id,full_name').eq('school_id', C.id).eq('is_active', true).order('full_name')).data;
    const r = await L.api(t.c, 'POST', '/api/promotion', { action: 'recommend', recommendation: 'promote', items: kids.slice(1).map(k => ({ student_id: k.id })) });
    const r2 = await L.api(t.c, 'POST', '/api/promotion', { action: 'recommend', student_id: kids[0].id, recommendation: 'repeat', note: 'Needs another year in reading and writing' });
    await go(t.page, '/teacher/promotion'); await shot(t.page, 'd5-teacher-promotion');
    const a = await open('C_ADMIN1'); await go(a.page, '/admin/promotion'); await shot(a.page, 'd5-admin-promotion'); const t3 = await text(a.page);
    out(r.status < 300 && r2.status < 300 && /Repeat|promote/i.test(t3), 'd5-recommend', `${r.status} ${r.json?.error || ''}, ${r2.status} ${r2.json?.error || ''}; admin page: ${t3.slice(0, 500)}`);
  });
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
