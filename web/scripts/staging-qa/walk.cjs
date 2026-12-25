// Read-only walk: every page per role and school (no clicks, no writes), 6 widths, plus page access guards.
// Usage: node walk.cjs [userTag ...]   Resumes: a page with a saved ok result is skipped. FRESH=1 redoes.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('walk');
const DIR = path.join(L.OUT, process.env.WALK_DIR || 'walk2'), OUT = path.join(DIR, 'results.json'); fs.mkdirSync(DIR, { recursive: true });
const WIDTHS = (process.env.WIDTHS || '375,768,1024,1280,1366,1920').split(',').map(Number);
const app = path.join(L.WEB, 'src/app');
const routes = (dir, base) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name.startsWith('[') ? [] : routes(path.join(dir, e.name), base + '/' + e.name)) : e.name === 'page.tsx' ? [base] : []);
const PREFIX = { superadmin: '/super-admin', owner: '/executive', admin: '/admin', accountant: '/accountant', teacher: '/teacher', parent: '/parent' };
const PAGES = Object.fromEntries(Object.entries(PREFIX).map(([r, p]) => [r, routes(path.join(app, '(portal)', p.slice(1)), p)]));
const USERS = [['superadmin', null, null], ...['alhira', 'roshan'].flatMap(s => [['owner', s, `${s}-owner`], ['admin', s, `${s}-admin1`], ['accountant', s, `${s}-acct1`], ['teacher', s, `${s}-teacher1`], ['parent', s, `${s}-fam1`]])];
const res = !process.env.FRESH && fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : { pages: {}, guards: {} };
const save = () => fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
const NET = /ERR_NETWORK|ERR_NAME|ERR_INTERNET|ENOTFOUND|ERR_SOCKET|ERR_CONNECTION|Timeout|ChunkLoadError/i;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const retry = async (fn, n = 3) => { for (let i = 1; ; i++) { try { return await fn(); } catch (e) { if (i >= n) throw e; await sleep(15000); } } };

(async () => {
  const only = process.argv.slice(2); const b = await L.launch();
  for (const [role, slug, tag] of USERS) {
    const who = tag || 'superadmin'; if (only.length && !only.includes(who)) continue;
    let ctx;
    try {
      ctx = await retry(async () => { const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); const u = tag ? U.get(tag) : { email: L.env.STAGING_SA_EMAIL, pw: L.env.STAGING_SA_PASSWORD };
        await L.uiLogin(c, slug ? `/${slug}/login` : '/login', u.email, u.pw); return c; });
    } catch (e) { console.log('LOGIN FAIL', who, e.message.split('\n')[0]); continue; }
    for (const p of PAGES[role]) {
      const key = `${who} ${p}`; if (res.pages[key]?.ok) continue;
      let r;
      for (let attempt = 1; attempt <= 3; attempt++) {
        const page = await ctx.newPage(); await page.setViewportSize({ width: 1440, height: 900 }); const errs = [], bad = [];
        page.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 160))); page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160)));
        page.on('response', x => x.url().includes('/api/') && x.status() >= 400 && bad.push(x.status() + ' ' + new URL(x.url()).pathname));
        page.on('requestfailed', x => x.url().includes('/api/') && !/ABORTED/.test(x.failure()?.errorText) && errs.push('REQFAIL ' + x.failure()?.errorText));
        r = { role, landed: '', errs, bad, widths: {}, ok: false, attempt };
        try {
          await page.goto(g.app + p, { waitUntil: 'networkidle', timeout: 90000 });
          await page.waitForFunction(() => !document.querySelector('[aria-busy="true"], .sk-line') && !/Loading[^\n]{0,30}…/.test(document.body.innerText), null, { timeout: 45000 }).catch(() => { r.stuckLoading = true; });
          await page.waitForTimeout(1500); r.landed = new URL(page.url()).pathname;
          const text = await page.locator('body').innerText(); r.couldNot = /Could Not Load/.test(text); r.len = text.length;
          r.suspect = [...new Set(text.match(/\b(NaN|undefined|null|Invalid Date|\[object Object\]|Beaconwood|SMS)\b/g) || [])];
          for (const w of WIDTHS) {
            await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(500);
            r.widths[w] = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            await page.screenshot({ path: path.join(DIR, `${who}${p.replace(/\//g, '_')}-${w}.png`), fullPage: true });
          }
          r.ok = !r.couldNot && r.len > 200 && !errs.some(x => NET.test(x));
        } catch (e) { errs.push('WALK ' + e.message.split('\n')[0]); }
        await page.close(); if (r.ok || !(r.len <= 200 || errs.some(x => NET.test(x)))) break; await sleep(15000);
      }
      res.pages[key] = r; save();
      console.log(r.ok ? 'ok ' : 'BAD', key, r.landed !== p ? '-> ' + r.landed : '', r.errs.length ? 'errs=' + r.errs.length : '', r.bad.length ? r.bad.join(',') : '', Object.entries(r.widths).filter(([, v]) => v > 1).map(([w, v]) => `overflow@${w}=${v}`).join(' '), r.suspect?.length ? 'suspect=' + r.suspect : '');
    }
    await ctx.close();
  }
  // Access guards: each page requested by anonymous and by one user of every other role.
  if (!only.length) {
    const actors = [['anonymous', null]];
    for (const [role, slug, tag] of USERS.filter(u => u[1] !== 'roshan')) actors.push([role, [slug, tag]]);
    for (const [role, who] of actors) {
      let ctx;
      try {
        ctx = await retry(async () => { const c = await L.newContext(b); if (role !== 'anonymous') { const [slug, tag] = who; const u = tag ? U.get(tag) : { email: L.env.STAGING_SA_EMAIL, pw: L.env.STAGING_SA_PASSWORD }; await L.uiLogin(c, slug ? `/${slug}/login` : '/login', u.email, u.pw); } return c; });
      } catch (e) { console.log('LOGIN FAIL guard', role, e.message.split('\n')[0]); continue; }
      const bypass = { 'x-vercel-protection-bypass': L.env.VERCEL_AUTOMATION_BYPASS_SECRET || '' };
      for (const [owner, list] of Object.entries(PAGES)) {
        if (owner === role) continue;
        for (const p of list) {
          const key = `${role} ${p}`; if (res.guards[key]?.ok !== undefined) continue;
          try {
            const x = await retry(() => ctx.request.get(g.app + p, { headers: bypass, maxRedirects: 0, timeout: 60000 }));
            const loc = x.headers()['location'] || ''; res.guards[key] = { status: x.status(), loc, ok: x.status() >= 300 && x.status() < 400 && !loc.includes(p) };
          } catch (e) { console.log('GUARD ERR', key, e.message.split('\n')[0]); }
        }
        save();
      }
      console.log('guards done', role); await ctx.close();
    }
  }
  await b.close();
  const P = Object.values(res.pages), G = Object.entries(res.guards);
  console.log(`pages ${P.length} ok ${P.filter(x => x.ok).length}; guards ${G.length} refused ${G.filter(([, x]) => x.ok).length}`);
  for (const [k, x] of G) if (!x.ok) console.log('GUARD OPEN', k, x.status, x.loc);
})().catch(e => { console.error('CRASH', e.message); process.exit(1); });
