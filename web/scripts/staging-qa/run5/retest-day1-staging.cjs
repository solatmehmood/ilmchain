// Retest of Day 1 fixes on staging. Writes nothing (the bad e-mail is refused).
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('retest-stg');
(async () => {
  const u = logins(); const b = await L.launch(); const out = (ok, id, m) => L.log(ok ? 'PASS' : 'FAIL', 'retest ' + id, m);
  const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page } = await L.uiLogin(ctx, '/crescent-model/login', u.A_ADMIN1_EMAIL, u.A_ADMIN1_PW);
  await page.goto(g.app + '/admin/setup', { waitUntil: 'networkidle' }); await page.locator('.cal-month .cal').waitFor();
  const cols = await page.evaluate(() => getComputedStyle(document.querySelector('.cal-month .cal')).gridTemplateColumns.split(' ').length); await shot(page, 'd1-retest-calendar');
  out(cols === 7, 'D1-02', 'calendar columns ' + cols);
  const ids = (await L.api(ctx, 'GET', '/api/admin/students')).json.students.slice(0, 2).map(x => x.id);
  const r = await L.api(ctx, 'POST', '/api/admin/families', { parent: { name: 'Khalid Khan', phone: '+92 310 4100000', email: 'p..check@example.com' }, student_ids: ids, portal: true });
  out(r.status === 400 && /valid email/i.test(r.json?.error || ''), 'D1-04', `${r.status} ${r.json?.error}`);
  const c2 = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const o = await L.uiLogin(c2, '/crescent-model/login', u.A_OWNER_EMAIL, u.A_OWNER_PW);
  await o.page.goto(g.app + '/owner/staff', { waitUntil: 'networkidle' }); await wait(2000); const t = await o.page.locator('body').innerText();
  out(/Every campus has a School Admin/.test(t) && !/without a principal|has a principal/i.test(t), 'D1-06', 'owner staff wording');
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
