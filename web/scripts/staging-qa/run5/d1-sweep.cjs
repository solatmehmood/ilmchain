// Day 1: every saved login signs in; first login of each role per school opens every page; then Logout.
const fs = require('fs'), path = require('path');
const { L, logins, wait, shot } = require('./common.cjs');
const g = L.guard('d1-sweep');
const APP = path.join(L.WEB, 'src/app/(portal)');
const routes = dir => { const out = []; const walk = (d, r) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) { if (!e.name.startsWith('[')) walk(path.join(d, e.name), r + '/' + e.name); } else if (e.name === 'page.tsx') out.push(r || '/'); } }; walk(path.join(APP, dir), '/' + dir); return out; };
const DIR = { OWNER: 'owner', ADMIN: 'admin', ACCT: 'accountant', T: 'teacher', P: 'parent' };
const SLUG = { A: 'crescent-model', B: 'margalla-heights', C: 'riverside-academy' };
(async () => {
  const b = await L.launch(); const u = logins(); const seen = new Set();
  const users = Object.keys(u).filter(k => /^[ABC]\d*_/.test(k) && k.endsWith('_EMAIL')).map(k => k.slice(0, -6));
  const list = [{ key: 'SA', dir: 'super-admin', login: '/login', email: L.env.STAGING_SA_EMAIL, pw: L.env.STAGING_SA_PASSWORD, full: true }];
  for (const k of users) { const school = k[0], role = k.split('_')[1].replace(/\d+$/, '').replace(/^PSIB$/, 'P'); const dir = DIR[role]; const tag = school + role; list.push({ key: k, dir, login: `/${SLUG[school]}/login`, email: u[k + '_EMAIL'], pw: u[k + '_PW'], full: !seen.has(tag) }); seen.add(tag); }
  for (const x of list.filter(y => !process.argv[2] || y.key.includes(process.argv[2]))) {
    const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const bad = []; let at = '';
    ctx.on('response', r => { if (r.status() >= 400 && /\/api\/|supabase\.co/.test(r.url())) bad.push(`${at} ${r.status()} ${new URL(r.url()).pathname}`); });
    try {
      const { page, errs, url } = await L.uiLogin(ctx, x.login, x.email, x.pw);
      const land = new URL(url).pathname; const okLand = land.startsWith('/' + x.dir);
      if (!x.full) { await ctx.close(); continue; L.log(okLand ? 'PASS' : 'FAIL', 'd1-signin', `${x.key} -> ${land}`); await ctx.close(); continue; }
      const problems = [];
      for (const r of routes(x.dir)) {
        at = r; const before = errs.length;
        await page.goto(g.app + r, { waitUntil: 'networkidle', timeout: 60000 }); await wait(900);
        const t = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
        const issues = [/Loading…/.test(t) && 'still loading', /\b(NaN|undefined|null|Invalid Date)\b/.test(t) && 'bad text ' + t.match(/.{0,40}\b(NaN|undefined|null|Invalid Date)\b.{0,30}/)[0], /Application error|This page could not be found/.test(t) && 'crash/404', /Beaconwood|beacons\.edu/i.test(t) && 'demo data', errs.length > before && 'console: ' + errs.slice(before).join(' ').slice(0, 160)].filter(Boolean);
        if (issues.length) problems.push(`${r}: ${issues.join('; ')}`);
        await shot(page, `sweep-${x.key}-${r.replace(/\W+/g, '-')}`);
      }
      at = 'logout';
      await page.goto(g.app + '/' + x.dir, { waitUntil: 'networkidle' }); await wait(600);
      await page.locator('button:visible').filter({ hasText: x.dir === 'owner' ? /School Owner/ : /Super Admin|School Admin|Accountant|Teacher|Parent/ }).first().click(); await wait(500);
      await page.locator('[role=menuitem]:visible').filter({ hasText: /Logout/i }).first().click(); await wait(2500);
      const out = new URL(page.url()).pathname;
      await page.goto(g.app + '/' + x.dir, { waitUntil: 'networkidle' }); await wait(800);
      const after = new URL(page.url()).pathname;
      L.log(okLand && /login/.test(out) && /login/.test(after) && !problems.length ? 'PASS' : 'FAIL', 'd1-sweep', `${x.key} pages ${routes(x.dir).length}, landed ${land}, logout -> ${out}, reopen -> ${after}${problems.length ? ' | ' + problems.join(' || ') : ''}`);
    } catch (e) { L.log('FAIL', 'd1-sweep', `${x.key} ${e.message.slice(0, 200)}`); }
    if (bad.length) L.log('INFO', 'd1-sweep-http', `${x.key} ${[...new Set(bad)].join(' , ').slice(0, 500)}`);
    await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
