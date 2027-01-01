// 1 Jan: Mark All Read, then reload in the same browser: does the unread count stay cleared?
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d5jan-bell3');
(async () => {
  const u = logins(); const b = await L.launch();
  for (const key of ['A1_P1', 'A_ADMIN1']) {
    const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      const { page: p } = await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']);
      const bell = p.locator('button[aria-label*="otification" i]:visible').first(); await wait(4000);
      const count = async () => (await bell.innerText()).trim() || '0'; const before = await count();
      await bell.click(); await wait(800); await p.getByText('Mark All Read').click(); await wait(1500); const after = await count();
      await p.reload({ waitUntil: 'networkidle' }); await wait(5000); const reloaded = await count();
      L.log(reloaded === '0' ? 'PASS' : 'FAIL', 'd5jan-bell3', `${key}: unread ${before}, after Mark All Read ${after}, after reload ${reloaded}`);
    } catch (e) { L.log('FAIL', 'd5jan-bell3', `${key}: ${e.message.split('\n')[0]}`); }
    await c.close();
  }
  await b.close();
})();
