// Staging check, browser clock at 5 Jan 2027: empty month picker year, campus summary export labels; and the picture-link refusal.
const fs = require('fs'); const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('jan-check');
(async () => {
  const u = logins(); const b = await L.launch();
  const run = async (key, fn) => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 }, acceptDownloads: true }); try { const { page: p } = await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']); await fn(p, c); } catch (e) { L.log('FAIL', 'jan-check', `${key}: ${e.message.split('\n')[0]}`); } await c.close(); };
  const picker = async (p, url, name) => { await p.goto(g.app + url, { waitUntil: 'networkidle' }); await wait(4000); await p.locator('#content button[aria-label*="onth"]:visible').first().click(); await wait(800); await shot(p, name); L.log('INFO', 'jan-check', `${url} picker: see ${name}.png`); };
  const jan = p => p.clock.setFixedTime(new Date('2027-01-05T10:00:00+05:00'));
  if (process.argv[2] !== 'export') await run('A_ADMIN1', async p => { await jan(p); await picker(p, '/admin/expenses', 'jan2-admin-picker'); });
  if (process.argv[2] !== 'export') await run('A1_P1', async p => { await jan(p); await picker(p, '/parent/fees', 'jan2-parent-picker'); });
  await run('A_OWNER', async (p, c) => {
    const r = await L.api(c, 'PATCH', '/api/auth/me', { avatarUrl: 'https://a.test/x.png' }); L.log(r.status === 400 ? 'PASS' : 'FAIL', 'jan-check', `picture link: ${r.status}`);
    await jan(p); await p.goto(g.app + '/owner/campuses', { waitUntil: 'networkidle' }); await wait(5000);
    await p.getByRole('button', { name: /^\s*Export\s*$/ }).first().click(); await p.locator('.ex-opts').waitFor({ timeout: 15000 }); await wait(500);
    const dl = p.waitForEvent('download', { timeout: 20000 }); await p.locator('button.btn-primary:visible', { hasText: /Export/ }).last().click();
    const file = await dl; const head = fs.readFileSync(await file.path(), 'utf8').split('\n')[0];
    L.log(file.suggestedFilename() === 'campus-summary-2027-01.csv' && /January Billed/.test(head) ? 'PASS' : 'FAIL', 'jan-check', `${file.suggestedFilename()} | ${head}`);
  });
  await b.close();
})();
