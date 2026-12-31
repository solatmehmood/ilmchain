// Staging check: the School Owner session menu lists only the running session and picking it says nothing.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('session-check');
(async () => {
  const u = logins(); const b = await L.launch(); const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page: p, errs } = await L.uiLogin(c, '/crescent-model/login', u.A_OWNER_EMAIL, u.A_OWNER_PW);
  await p.goto(g.app + '/owner', { waitUntil: 'networkidle' }); await wait(5000);
  await p.getByRole('button', { name: 'Switch academic session' }).click(); await wait(600); await shot(p, 'session-menu');
  const items = await p.locator('.menu.open [role=menuitem]').allInnerTexts();
  await p.locator('.menu.open [role=menuitem]').first().click(); await wait(1200);
  const toast = /Academic session switched/.test(await p.locator('body').innerText()); const open = await p.locator('.menu.open [role=menuitem]').count();
  L.log(items.length === 1 && /2026.27/.test(items[0]) && /Active/.test(items[0]) && !toast && !open && !errs.length ? 'PASS' : 'FAIL', 'session-check', `items ${JSON.stringify(items.map(x => x.replace(/\s+/g, ' ')))}; toast ${toast}; menu open ${open}; errors ${errs.length}`);
  await b.close();
})();
