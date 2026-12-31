// 31 Dec: the Accountant takes one cash fee, then the same payment is sent again through the API and must be refused.
const { L, logins, wait, shot, choose } = require('./common.cjs'); const g = L.guard('d3-fee31');
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page: p, errs } = await L.uiLogin(ctx, '/crescent-model/login', u.A_ACCT1_EMAIL, u.A_ACCT1_PW);
  const today = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  if ((await s.from('fee_payments').select('id').eq('paid_date', today)).data.length) throw new Error('a payment dated today already exists; not paying again');
  await p.goto(g.app + '/accountant/challans', { waitUntil: 'networkidle', timeout: 60000 }); await wait(5000);
  await p.getByText('Class Five-A', { exact: true }).first().click(); await wait(2500);
  await p.locator('tr button', { hasText: /^\s*Collect\s*$/i }).first().click(); await wait(1500);
  const d = p.locator('[role=dialog]:visible').last(); const m = d.locator('.ss-wrap:has([name=method])');
  if (await m.count()) await choose(p, m, 'Cash'); else await d.getByRole('button', { name: /^Cash/i }).first().click();
  const res = p.waitForResponse(r => r.url().includes('/api/accountant/payments') && r.request().method() === 'POST', { timeout: 60000 });
  await d.getByRole('button', { name: /Save And issue receipt/i }).click(); const r = await res; const sent = r.request().postDataJSON(); await wait(2500); await shot(p, 'd3-fee31-receipt');
  L.log(r.status() === 201 ? 'PASS' : 'FAIL', 'd3-fee31', `cash PKR ${sent.amount_pkr}: ${r.status()}`);
  const again = await L.api(ctx, 'POST', '/api/accountant/payments', { ...sent, receipt_no: undefined });
  const rows = (await s.from('fee_payments').select('receipt_no,amount_pkr,paid_date').eq('challan_id', sent.challan_id)).data;
  L.log(again.status >= 400 && again.status < 500 && rows.length === 1 ? 'PASS' : 'FAIL', 'd3-fee31', `second payment: ${again.status} ${again.json?.error || ''}; rows ${rows.length} ${JSON.stringify(rows)}`);
  const ch = (await s.from('fee_challans').select('challan_no,status,paid_pkr').eq('id', sent.challan_id)).data[0]; L.log('INFO', 'd3-fee31', JSON.stringify(ch));
  if (errs.length) L.log('FAIL', 'd3-fee31-console', errs.slice(0, 3).join(' | '));
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
