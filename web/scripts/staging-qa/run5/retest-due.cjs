// One real mid-month admission with a voucher (kept data); due date must be admission + 7 days.
const { L, logins, wait, choose } = require('./common.cjs'); const g = L.guard('retest-due');
(async () => {
  const u = logins(); const b = await L.launch(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page } = await L.uiLogin(ctx, '/crescent-model/login', u.A_ADMIN3_EMAIL, u.A_ADMIN3_PW);
  await page.goto(g.app + '/admin/students', { waitUntil: 'networkidle' }); await wait(1500);
  await page.locator('button').filter({ hasText: /^\s*Add Student/i }).first().click(); await wait(900);
  const d = page.locator('[role=dialog]').last();
  await d.locator('input[name=name]').fill('Moiz Warraich'); await choose(page, d.locator('.ss-wrap:has([name=gender])'), 'Male'); await choose(page, d.locator('.ss-wrap:has([name=cls])'), 'Class Eight-A');
  await d.locator('input[name=guardian]').fill('Sohail Warraich'); await d.locator('input[name=phone]').fill('+92 321 6604182');
  const res = page.waitForResponse(x => x.url().includes('/api/admin/students') && x.request().method() === 'POST', { timeout: 40000 });
  await d.locator('input[name=name]').press('Enter'); const j = await (await res).json();
  const s = L.serviceClient(); const ch = (await s.from('fee_challans').select('due_date,challan_no').eq('challan_no', j.challan?.challan_no ?? '')).data;
  const want = new Date(Date.now() + 5 * 3600e3 + 7 * 86400e3).toISOString().slice(0, 10);
  L.log(ch?.[0]?.due_date === want ? 'PASS' : 'FAIL', 'retest due', `voucher due ${ch?.[0]?.due_date}, expected ${want}`);
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
