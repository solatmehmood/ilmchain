// Staging retest of D5-01..03 (D5-02 also runs in d5-jan1-bell3.cjs). Read only apart from bell read state.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d5jan-fixes');
(async () => {
  const u = logins(); const b = await L.launch();
  const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page: p, errs } = await L.uiLogin(c, '/crescent-model/login', u.A_ADMIN1_EMAIL, u.A_ADMIN1_PW);
  await p.goto(g.app + '/admin/test-schedule', { waitUntil: 'networkidle' }); await wait(5000); await shot(p, 'd5jan-fix-tests');
  const month = (await p.locator('.wk-nav').innerText()).replace(/\s+/g, ' ');
  L.log(/January 2027/.test(month) ? 'PASS' : 'FAIL', 'd5jan-fixes', `D5-01 calendar: ${month}`);
  await p.goto(g.app + '/admin', { waitUntil: 'networkidle' }); await wait(6000); await shot(p, 'd5jan-fix-overview');
  const t = await p.locator('#content').innerText();
  L.log(/Replied, not yet resolved/.test(t) && !/awaiting a reply/.test(t) ? 'PASS' : 'FAIL', 'd5jan-fixes', `D5-03: ${(t.match(/.*(open complaint|awaiting a reply|Replied).*/g) || []).join(' | ')}`);
  if (errs.length) L.log('FAIL', 'd5jan-fixes', errs[0]);
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 400)); process.exit(1); });
