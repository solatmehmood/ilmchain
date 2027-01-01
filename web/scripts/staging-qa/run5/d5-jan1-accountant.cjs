// 1 Jan, Accountant: generate January vouchers class by class, then take cash and online (1Link) payments.
// Safe to re-run: classes with no missing voucher are skipped; a campus with 2 receipts dated today collects no more.
const { L, logins, wait, shot, choose } = require('./common.cjs'); const g = L.guard('d5jan-accountant'); const PLAN = require('./plan.cjs');
(async () => {
  const b = await L.launch(); const s = L.serviceClient(); const u = logins(); const want = new Date(Date.now() + 5 * 3600e3 + 7 * 86400e3).toISOString().slice(0, 10);
  for (const c of PLAN.filter(c => !process.argv[2] || c.id === process.argv[2])) {
    const key = c.admin.replace('ADMIN', 'ACCT'); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      const { page: p, errs } = await L.uiLogin(ctx, `/${c.slug}/login`, u[key + '_EMAIL'], u[key + '_PW']);
      const home = async () => { await p.goto(g.app + '/accountant/challans', { waitUntil: 'networkidle', timeout: 60000 }); await wait(5000); };
      const sheet = async cls => { await home(); await p.getByText(cls, { exact: true }).first().click(); await wait(2500); };
      const d = () => p.locator('[role=dialog]:visible').last();
      for (const sec of c.sections) {
        const cls = `${sec.grade}-${sec.section}`; await sheet(cls);
        const gen = p.locator('button:visible', { hasText: /Generate \d+ Voucher/i });
        if (!(await gen.count())) continue;
        await gen.first().click(); await wait(1200);
        const res = p.waitForResponse(r => r.url().includes('/api/accountant/challans') && r.request().method() === 'POST', { timeout: 40000 });
        await d().getByRole('button', { name: /Generate vouchers/i }).click(); const r = await res; const sent = r.request().postDataJSON(); await wait(2000);
        L.log(r.status() < 300 && sent.due_date === want && String(sent.billing_month || sent.month || '').includes('2027-01') ? 'PASS' : 'FAIL', 'd5jan-generate', `${c.id} ${cls}: ${r.status()} due ${sent.due_date} month ${sent.billing_month || sent.month} keys ${Object.keys(sent)}`);
      }
      const acct = (await s.from('profiles').select('id,campus_id').eq('email', u[key + '_EMAIL']).single()).data;
      let paid = (await s.from('fee_payments').select('id', { count: 'exact', head: true }).eq('campus_id', acct.campus_id).eq('paid_date', '2027-01-01')).count || 0;
      for (const sec of c.sections) {
        if (paid >= 2) break; const cls = `${sec.grade}-${sec.section}`; await sheet(cls);
        const collect = p.locator('#content tr button, main tr button, tr button', { hasText: /^\s*Collect\s*$/i });
        if (!(await collect.count())) continue;
        const method = paid % 2 ? 'Online' : 'Cash';
        await collect.first().click(); await wait(1200);
        const m = d().locator('.ss-wrap:has([name=method])');
        if (await m.count()) await choose(p, m, method === 'Online' ? 'Online (1Link)' : 'Cash'); else await d().getByRole('button', { name: new RegExp(method === 'Online' ? '1Link|Online' : '^Cash', 'i') }).first().click();
        if (method === 'Online') await d().locator('[name=ref], [name=reference]').first().fill('1LINK-01JAN-' + (4100 + paid)).catch(() => {});
        await shot(p, `d5jan-${c.id}-pay-form`);
        const res = p.waitForResponse(r => r.url().includes('/api/accountant/payments') && r.request().method() === 'POST', { timeout: 60000 });
        res.catch(async () => shot(p, `d5jan-${c.id}-pay-fail`).catch(() => {}));
        await d().getByRole('button', { name: /Save And issue receipt/i }).click(); const r = await res; const sent = r.request().postDataJSON(); await wait(2000);
        L.log(r.status() < 300 ? 'PASS' : 'FAIL', 'd5jan-payment', `${c.id} ${cls}: ${r.status()} ${sent.method} PKR ${sent.amount_pkr ?? sent.amount}`); await shot(p, `d5jan-${c.id}-receipt-${method}`);
        if (r.status() < 300) paid++;
      }
      await home(); await shot(p, `d5jan-${c.id}-fees`);
      if (errs.length) L.log('FAIL', 'd5jan-acct-console', `${c.id}: ${errs.slice(0, 2).join(' | ')}`);
    } catch (e) { L.log('FAIL', 'd5jan-accountant', `${c.id}: ${e.message.replace(/\s+/g, ' ').slice(0, 300)}`); }
    await ctx.close();
  }
  await b.close();
})();
