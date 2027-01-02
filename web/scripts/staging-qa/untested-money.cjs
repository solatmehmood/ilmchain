// Overdue reminder (crescent-model, Daniyal Awan) and Super Admin Mark Paid with screenshot and double click (green-valley). Adds data.
require('./run5/common.cjs'); const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('untested-money'); const S = L.serviceClient(); const wait = ms => new Promise(z => setTimeout(z, ms));
(async () => {
  const b = await L.launch(); const since = new Date().toISOString();
  for (const tag of ['A_ACCT2', 'A_ACCT3', 'A_ACCT1']) {
    const c = await U.session(b, 'crescent-model', tag).catch(() => null); if (!c) continue; const p = await c.newPage(); await p.goto(g.app + '/accountant/defaulters', { waitUntil: 'networkidle' }); await wait(3500);
    const row = p.locator('main tbody tr', { hasText: 'Daniyal Awan' }); if (!await row.count()) { await c.close(); continue; }
    const shown = (await row.first().innerText()).replace(/\s+/g, ' '); await row.first().getByRole('button', { name: /remind/i }).click(); await wait(2000);
    const send = p.locator('[role=dialog] button, .drawer button, .modal button').filter({ hasText: /send|email/i }).first(); if (await send.isVisible().catch(() => false)) await send.click(); await wait(6000);
    const log = (await S.from('notification_logs').select('status,payload,recipient').eq('event_type', 'overdue_reminder').gte('created_at', since)).data || [];
    L.log(log.length === 1 && log[0].status === 'sent' ? 'PASS' : 'FAIL', 'reminder', `${tag}: row "${shown}"; logged ${log.length} ${log.map(l => l.status + ' amount ' + l.payload.amountPKR)}`); await c.close(); break;
  }
  const school = async () => (await S.from('schools').select('id,next_invoice_date,status').eq('slug', 'green-valley').single()).data; const before = await school();
  const count = async () => (await S.from('school_payments').select('id', { count: 'exact', head: true }).eq('school_id', before.id)).count;
  const n0 = await count(); const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); await L.uiLogin(c, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD); const p = await c.newPage();
  await p.goto(`${g.app}/super-admin/schools?open=${before.id}`, { waitUntil: 'networkidle' }); await wait(3000); await p.locator('[data-act=mark-paid]').click(); await wait(1200);
  const png = path.join(L.OUT, 'untested', 'proof.png'); await p.screenshot({ path: png, clip: { x: 0, y: 0, width: 300, height: 200 } }); await p.setInputFiles('input[name=proof]', png); await wait(2500);
  await p.locator('input[name=reference]').fill('QA-STG-MARKPAID'); await p.getByRole('button', { name: 'Save Payment' }).dblclick(); await wait(8000);
  const after = await school(), n1 = await count(); L.log(n1 - n0 === 1 && after.next_invoice_date > before.next_invoice_date ? 'PASS' : 'FAIL', 'mark-paid', `rows +${n1 - n0}; next due ${before.next_invoice_date} to ${after.next_invoice_date}; status ${after.status}`);
  await p.goto(`${g.app}/super-admin/payments`, { waitUntil: 'networkidle' }); await wait(3000); const text = await p.locator('main').innerText(); const pay = (await S.from('school_payments').select('id').eq('school_id', before.id).order('created_at', { ascending: false }).limit(1)).data[0];
  const pr = await c.request.get(`${g.app}/api/super-admin/payments/${pay.id}`); L.log(/green valley/i.test(text) && pr.status() === 200 ? 'PASS' : 'FAIL', 'history', `${p.url().replace(g.app, '')} lists school ${/green valley/i.test(text)}; screenshot request ${pr.status()}`);
  await b.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
