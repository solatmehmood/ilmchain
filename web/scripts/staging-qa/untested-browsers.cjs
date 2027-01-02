// Firefox and WebKit (Safari engine): sign in per role, open main pages, no script errors, no sideways scroll. Then a slow connection in Chrome.
require('./run5/common.cjs'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('untested-browsers'); const wait = ms => new Promise(z => setTimeout(z, ms));
const PW = require(require('../design-qa/roles.cjs').PW);
const SETS = { D_OWNER: ['/owner', '/owner/campuses'], D_ADMIN1: ['/admin', '/admin/students', '/admin/timetable'], D_ACCT1: ['/accountant', '/accountant/challans'], D1_T1: ['/teacher', '/teacher/attendance'], D1_P1: ['/parent', '/parent/fees'] };
(async () => {
  for (const name of ['firefox', 'webkit']) for (const [w, h] of [[1440, 900], [390, 844]]) {
    const b = await PW[name].launch().catch(e => { L.log('FAIL', name, 'cannot start: ' + e.message.split('\n')[0]); return null; }); if (!b) break;
    for (const [tag, pages] of Object.entries(SETS)) {
      const u = U.get(tag); const c = await L.newContext(b, { viewport: { width: w, height: h } }); const bad = [];
      try {
        await L.uiLogin(c, '/green-valley/login', u.email, u.pw); const p = await c.newPage(); p.on('pageerror', e => bad.push(e.message.slice(0, 90)));
        for (const url of pages) { await p.goto(g.app + url, { waitUntil: 'networkidle', timeout: 90000 }); await wait(2500); const r = await p.evaluate(() => ({ len: document.querySelector('main')?.innerText.length || 0, wide: document.documentElement.scrollWidth - innerWidth })); if (r.len < 60) bad.push(url + ' empty'); if (r.wide > 2) bad.push(url + ' scrolls sideways ' + r.wide + 'px'); await p.screenshot({ path: `${L.OUT}/untested/${name}-${w}${url.replace(/\//g, '_')}.png` }); }
      } catch (e) { bad.push(e.message.split('\n')[0].slice(0, 120)); }
      L.log(bad.length ? 'FAIL' : 'PASS', name, `${w}px ${tag}: ${bad.slice(0, 3).join(' | ') || pages.length + ' pages ok'}`); await c.close();
    }
    await b.close();
  }
  const b = await L.launch();
  for (const tag of ['D_OWNER', 'D_ACCT1', 'D1_P1']) {
    const u = U.get(tag); const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } }); await L.uiLogin(c, '/green-valley/login', u.email, u.pw); const home = SETS[tag][0];
    await c.route('**/api/**', async r => { await wait(5000); await r.fallback(); }); const p = await c.newPage(); const t0 = Date.now(); await p.goto(g.app + home, { waitUntil: 'commit' }); await wait(3500);
    const early = await p.locator('main').innerText().catch(() => ''); await p.screenshot({ path: `${L.OUT}/untested/slow-${tag}-early.png` }); await p.waitForLoadState('networkidle', { timeout: 90000 }).catch(() => {}); await wait(3000); const late = await p.locator('main').innerText().catch(() => '');
    const zeros = (early.match(/PKR 0\b|\b0%/g) || []).length; L.log(late.length > 100 && !zeros ? 'PASS' : 'FAIL', 'slow', `${tag}: after 3.5s ${early.length} chars, zero figures ${zeros}; final ${late.length} chars at ${Math.round((Date.now() - t0) / 1000)}s: ${early.replace(/\s+/g, ' ').slice(0, 90)}`); await c.close();
  }
  await b.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
