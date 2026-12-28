// School Owner: every page at 390 and 820, access by other roles, other-school ids. LOCAL DB ONLY. Env: QA_SLUG + QA_PREFIX of a seeded school (ad-cases/seed.cjs).
const K = require('../ad-cases/lib.cjs'); const S = K.suite('so-access');
const P = process.env.QA_PREFIX || 'qa-cg'; const U = (k) => `${P}-${k}@ilmchain.test`;
const PAGES = ['', '/campuses', '/students', '/staff', '/results', '/finance', '/ops', '/complaints', '/notices', '/alumni', '/settings', '/guides'];
const APIS = ['overview', 'campuses', 'staff', 'attendance', 'expenses', 'issues', 'notices', 'accountant-pay', 'campus-detail'];
(async () => {
  const { p, log } = await K.session(U('owner'));
  await S.t('SO-UI-01', 'Regression', 'Every Owner page at 390, 820 and 1440 wide', 'No sideways overflow; each page has content', async () => {
    const bad = [];
    for (const [w, h] of [[390, 844], [820, 1000], [1440, 900]]) { await p.setViewportSize({ width: w, height: h });
      for (const r of PAGES) { await K.go(p, '/owner' + r); await K.w(1800); await p.screenshot({ path: `${K.OUT}/shots/so${r.replace('/', '-') || '-home'}-${w}.png`, fullPage: w === 1440 });
        if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) bad.push(`${r || '/'} ${w} overflow`);
        if ((await p.locator('#content').innerText()).trim().length < 40) bad.push(`${r || '/'} ${w} empty`); } }
    K.ok(!bad.length, bad.join(', '));
  });
  await S.t('SO-ERR-01', 'Regression', 'Console and failed requests while walking the Owner pages', 'None', async () => { K.ok(!log.console.length && !log.net.length, [...log.console, ...log.net].slice(0, 3).join(' ;; ')); });
  await S.t('SO-SEC-02', 'Security', 'School Admin, Accountant, Teacher, Parent, signed out: Owner APIs and /owner', 'Refused (School Admin: own campus only); Owner page not shown', async () => {
    const bad = [];
    for (const who of ['admin1', 'acct1', 't01A', 'parent3', null]) {
      let ctx, page;
      if (who) { const s = await K.session(U(who)); ctx = s.ctx; page = s.p; } else { const s = await K.session(U('owner')); ctx = s.ctx; page = s.p; await ctx.clearCookies(); }
      for (const a of APIS) { const r = await K.api(ctx, 'GET', `/api/executive/${a}`);
        // School Admin shares staff, issues and notices: allowed, own campus only.
        if (who === 'admin1' && ['staff', 'issues', 'notices'].includes(a)) { const own = await K.campus(); const list = Object.values(r.json?.data || r.json || {}).find(Array.isArray) || []; if (list.some((x) => x.campus_id && x.campus_id !== own)) bad.push(`admin1 ${a} shows another campus`); }
        else if (r.status < 400) bad.push(`${who || 'signed out'} ${a} ${r.status}`); }
      await page.goto(K.APP + '/owner'); await K.w(2500); if (new URL(page.url()).pathname.startsWith('/owner') && /Campus|Surplus/.test(await page.locator('body').innerText())) bad.push(`${who || 'signed out'} sees /owner`);
      await ctx.close();
    }
    K.ok(!bad.length, bad.join(', '));
  });
  await S.done(); process.exit(0);
})().catch((e) => { console.log(e.message.split('\n')[0]); process.exit(1); });
