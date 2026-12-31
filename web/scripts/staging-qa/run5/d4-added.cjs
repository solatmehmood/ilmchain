// Added checks: two tabs and two devices, sign out, page load time, How To Use pages, Reset, overdue figures.
const fs = require('fs'), path = require('path'); const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d4-added'); const out = (ok, sec, m) => L.log(ok ? 'PASS' : 'FAIL', sec, m);
(async () => {
  const u = logins(); const b = await L.launch(); const s = L.serviceClient();
  const open = async (key, slug = 'crescent-model') => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const r = await L.uiLogin(c, `/${slug}/login`, u[key + '_EMAIL'], u[key + '_PW']); return { c, ...r }; };
  const step = async (n, fn) => { try { await fn(); } catch (e) { out(false, 'd4-' + n, e.message.replace(/\s+/g, ' ').slice(0, 300)); } };

  await step('session', async () => {
    const one = await open('A_ADMIN1'), two = await open('A_ADMIN1'); const tab = await one.c.newPage(); await tab.goto(g.app + '/admin/students', { waitUntil: 'networkidle' }); await wait(3000);
    out((await L.api(one.c, 'GET', '/api/admin/classes')).status === 200 && (await L.api(two.c, 'GET', '/api/admin/classes')).status === 200, 'd4-session', 'same user on two devices and two tabs works');
    await one.page.goto(g.app + '/admin', { waitUntil: 'networkidle' }); await wait(2500); await one.page.locator('header button', { hasText: /School Admin/ }).first().click(); await wait(800); await one.page.getByText('Logout', { exact: true }).click(); await wait(1500);
    const yes = one.page.locator('[role=dialog]:visible button', { hasText: /Log ?out|Sign out|Yes/i }); if (await yes.count()) await yes.last().click(); await wait(4000);
    const same = await L.api(one.c, 'GET', '/api/admin/classes'); await tab.reload({ waitUntil: 'networkidle' }); await wait(3000);
    out(same.status === 401 && /login/.test(tab.url()), 'd4-session', `after Logout: API ${same.status}, other tab at ${new URL(tab.url()).pathname}`);
    L.log('INFO', 'd4-session', `second device after Logout on the first: ${(await L.api(two.c, 'GET', '/api/admin/classes')).status}`);
    await two.c.clearCookies(); await two.page.goto(g.app + '/admin', { waitUntil: 'networkidle' }); await wait(2000); out(/login/.test(two.page.url()), 'd4-session', `expired session opens ${new URL(two.page.url()).pathname}`);
  });
  await step('speed', async () => {
    for (const [key, role] of [['A_OWNER', 'owner'], ['A_ADMIN1', 'admin'], ['A_ACCT1', 'accountant'], ['A1_T1', 'teacher'], ['A1_P1', 'parent']]) {
      const a = await open(key); const slow = []; let max = 0; const dirs = fs.readdirSync(path.join(L.WEB, 'src/app/(portal)', role), { withFileTypes: true }).filter(d => d.isDirectory() && !/\[/.test(d.name)).map(d => '/' + d.name);
      for (const d of ['', ...dirs]) { const at = Date.now(); await a.page.goto(`${g.app}/${role}${d}`, { waitUntil: 'networkidle', timeout: 60000 }); const sec = (Date.now() - at) / 1000; max = Math.max(max, sec); if (sec > 5) slow.push(`${d || '/'} ${sec.toFixed(1)} s`); }
      out(!slow.length && !a.errs.length, 'd4-speed', `${role}: ${dirs.length + 1} pages, slowest ${max.toFixed(1)} s${slow.length ? '; over 5 s: ' + slow.join(', ') : ''}${a.errs.length ? '; console ' + a.errs[0] : ''}`);
      await a.page.goto(`${g.app}/${role}/guides`, { waitUntil: 'networkidle' }); await wait(3000); const t = (await a.page.locator('#content').innerText()).replace(/\s+/g, ' '); await shot(a.page, `d4-guides-${role}`);
      L.log('INFO', 'd4-guides', `${role}: ${t.slice(0, 220)}`); await a.c.close();
    }
  });
  await step('reset', async () => {
    const a = await open('A_ADMIN1'); const p = a.page; await p.goto(g.app + '/admin/students', { waitUntil: 'networkidle' }); await wait(3500);
    const rows = () => p.locator('#content table tbody tr').count(); const all = await rows(); await p.locator('#content input[type=search], #content input[placeholder*="Search" i]').first().fill('Khan'); await wait(2000); const few = await rows();
    await p.locator('#content button:visible', { hasText: /^\s*Reset\s*$/ }).first().click(); await wait(2000); const back = await rows(); out(few < all && back === all, 'd4-reset-filter', `${all} rows, search ${few}, after Reset ${back}`); await a.c.close();
  });
  await step('dues', async () => {
    const a = await open('A_ACCT1'); const p = a.page; await p.goto(g.app + '/accountant', { waitUntil: 'networkidle' }); await wait(4500); const t = (await p.locator('#content').innerText()).replace(/\s+/g, ' '); await shot(p, 'd4-acct-dues');
    const me = (await s.from('profiles').select('campus_id').eq('email', u.A_ACCT1_EMAIL).single()).data; const open_ = (await s.from('fee_challans').select('due_date,status').eq('campus_id', me.campus_id).neq('status', 'Paid')).data;
    L.log('INFO', 'd4-dues', `database: ${open_.length} unpaid, ${open_.filter(x => x.due_date < '2026-12-31').length} overdue; overview: ${t.slice(0, 500)}`); await a.c.close();
  });
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
