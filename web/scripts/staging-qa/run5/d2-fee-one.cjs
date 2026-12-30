// Day 2: the Accountant's row Generate on one School C student; the voucher must be due in 7 days, not today.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d2-fee-one');
(async () => {
  const u = logins(); const b = await L.launch(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page: p } = await L.uiLogin(ctx, '/riverside-academy/login', u.C_ACCT1_EMAIL, u.C_ACCT1_PW);
  await p.goto(g.app + '/accountant/challans', { waitUntil: 'networkidle' }); await wait(5000);
  await p.getByText('Class Two-A', { exact: true }).first().click(); await wait(2500);
  const row = p.locator('#content tr', { has: p.locator('button', { hasText: /^\s*Generate\s*$/ }) }).first();
  const name = (await row.innerText()).split('\n').map(x => x.trim()).filter(Boolean)[1];
  const res = p.waitForResponse(r => r.url().includes('/api/accountant/challans') && r.request().method() === 'POST', { timeout: 30000 });
  await row.locator('button', { hasText: /Generate/ }).click(); const r = await res; const sent = r.request().postDataJSON(); await wait(2500);
  const want = new Date(Date.now() + 5 * 3600e3 + 7 * 86400e3).toISOString().slice(0, 10);
  L.log(r.status() < 300 && sent.due_date === want ? 'PASS' : 'FAIL', 'd2-voucher-due', `${name}: ${r.status()} due ${sent.due_date}, expected ${want}`);
  await shot(p, 'd2-voucher-due'); await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
