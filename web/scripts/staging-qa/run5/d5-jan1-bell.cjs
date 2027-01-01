// 1 Jan, read only: first bell item of each role opens something; Super Admin revenue and payment history in January.
const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('d5jan-bell');
(async () => {
  const u = logins(); const b = await L.launch();
  for (const key of (process.argv[2]||'SA,A_OWNER,A_ADMIN1,A_ACCT1,A1_T1,A1_P1').split(',')) {
    const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      const { page: p, errs } = key === 'SA' ? await L.uiLogin(c, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD) : await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']);
      if (key === 'SA') for (const url of ['/super-admin', '/super-admin/revenue', '/super-admin/payments']) {
        await p.goto(g.app + url, { waitUntil: 'networkidle' }); await wait(4000); await shot(p, 'd5jan-sa' + url.replace(/\//g, '-'));
        const t = await p.locator('#content').innerText();
        L.log(/NaN|undefined|Invalid Date|Could Not Load/.test(t) ? 'FAIL' : 'INFO', 'd5jan-sa', `${url}: ${[...new Set(t.match(/(Dec|Jan)[a-z]* 202[67]/g) || [])].join(', ')}`);
      }
      await wait(3000); await p.locator('button[aria-label*="otification" i]:visible').first().click(); await wait(1200); await shot(p, `d5jan-bell-${key}`);
      const items = p.locator('[class*=notif] button:visible, [class*=notif] [role=menuitem]:visible, .menu.open button:visible, .menu.open .mi:visible');
      const at = await items.first().count() && /Mark All/.test(await items.first().innerText()) ? 1 : 0; const n = await items.count() - at; let opened = '-';
      if (n) { const label = (await items.nth(at).innerText()).replace(/\s+/g, ' '); const from = p.url(); await items.nth(at).click(); await wait(2500); opened = `"${label.slice(0, 70)}" to ${new URL(p.url()).pathname}${p.url() === from ? ' (same page)' : ''}, drawer ${await p.locator('.drawer.open').count()}`; await shot(p, `d5jan-bell-${key}-open`); }
      L.log(errs.length ? 'FAIL' : 'INFO', 'd5jan-bell', `${key}: ${n} items; ${opened}${errs.length ? '; ' + errs[0].slice(0, 100) : ''}`);
    } catch (e) { L.log('FAIL', 'd5jan-bell', `${key}: ${e.message.split('\n')[0]}`); }
    await c.close();
  }
  await b.close();
})();
