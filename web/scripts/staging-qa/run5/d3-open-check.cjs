// Day 3 follow-up, read-only: homework drawer's default due date and the School Owner bell text for an open, replied complaint.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d3-open-check');
(async () => {
  const u = logins(); const b = await L.launch();
  const run = async (key, fn) => { const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); try { const { page: p } = await L.uiLogin(ctx, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']); await fn(p); } catch (e) { L.log('FAIL', 'd3-open-check', `${key}: ${e.message.split('\n')[0]}`); } await ctx.close(); };
  await run('A1_T1', async p => {
    await p.goto(g.app + '/teacher/diary', { waitUntil: 'networkidle' }); await wait(5000);
    await p.locator('#content button.btn-primary').first().click(); await wait(1200);
    const due = await p.locator('.drawer.open .diary-due').innerText(); await shot(p, 'd3-homework-due');
    L.log('INFO', 'd3-open-check', `homework ${due.replace(/\s+/g, ' ')}`);
  });
  await run('A_OWNER', async p => {
    await p.goto(g.app + '/owner', { waitUntil: 'networkidle' }); await wait(5000);
    await p.getByRole('button', { name: /Notifications/i }).first().click(); await wait(1500); await shot(p, 'd3-owner-bell');
    L.log('INFO', 'd3-open-check', `bell: ${(await p.locator('body').innerText()).split('Notifications').pop().replace(/\s+/g, ' ').slice(0, 500)}`);
  });
  await b.close();
})();
