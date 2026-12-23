// Read-only: (1) basic accessibility on main pages per role, (2) slow-3G load: no false zeros or blank page. All writes are blocked.
const fs = require('fs'), path = require('path'); const L = require('./lib.cjs'), U = require('./users.cjs'); const g = L.guard('a11y');
const SETS = [['alhira-admin1', ['/admin', '/admin/students', '/admin/setup', '/admin/exams']], ['alhira-acct1', ['/accountant', '/accountant/challans', '/accountant/payroll']], ['alhira-teacher1', ['/teacher', '/teacher/attendance', '/teacher/exams']], ['alhira-fam1', ['/parent', '/parent/fees', '/parent/report-card']], ['alhira-owner', ['/executive', '/executive/campuses', '/executive/staff']]];
(async () => {
  const br = await L.launch(); const out = { a11y: [], slow: [] };
  for (const [tag, pages] of SETS) {
    const c = await L.newContext(br, { viewport: { width: 1280, height: 800 } }); await c.route('**/api/**', r => r.request().method() === 'GET' ? r.continue() : r.abort());
    const u = U.get(tag); await L.uiLogin(c, '/alhira/login', u.email, u.pw); const p = c.pages()[0] || await c.newPage();
    for (const u2 of pages) {
      await p.goto(g.app + u2, { waitUntil: 'networkidle' }).catch(() => {}); await p.waitForTimeout(3000);
      const r = await p.evaluate(() => {
        const vis = e => e.getBoundingClientRect().width > 0 && getComputedStyle(e).visibility !== 'hidden';
        const name = e => (e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.title || e.textContent || (e.labels && [...e.labels].map(l => l.textContent).join()) || e.getAttribute('placeholder') || '').trim();
        const d = e => (e.outerHTML.slice(0, 90));
        return { noName: [...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea')].filter(e => vis(e) && !name(e)).map(d), imgNoAlt: [...document.images].filter(i => vis(i) && !i.hasAttribute('alt')).map(d), lang: document.documentElement.lang, h1: document.querySelectorAll('h1').length, clickDiv: [...document.querySelectorAll('tr[onclick],div[onclick]')].length };
      });
      let lost = 0; for (let i = 0; i < 25; i++) { await p.keyboard.press('Tab'); if (await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body) return false; const s = getComputedStyle(e); return s.outlineStyle === 'none' && s.boxShadow === 'none'; })) lost++; }
      out.a11y.push({ tag, page: u2, ...r, focusNoRing: lost });
    }
    const cdp = await c.newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 200 * 1024, uploadThroughput: 90 * 1024 });
    const t0 = Date.now(); await p.goto(g.app + pages[0], { waitUntil: 'commit', timeout: 120000 }).catch(() => {}); const snaps = [];
    for (const s of [3, 8, 20, 45]) { await p.waitForTimeout(s * 1000 - (Date.now() - t0) > 0 ? s * 1000 - (Date.now() - t0) : 0); const txt = await p.locator('body').innerText().catch(() => ''); snaps.push({ s, len: txt.length, zeros: (txt.match(/PKR 0\b|\n0\n/g) || []).length, fail: /Could Not Load|Something went wrong/i.test(txt) }); }
    out.slow.push({ tag, page: pages[0], snaps }); console.log('slow', tag, JSON.stringify(snaps)); await c.close();
  }
  for (const x of out.a11y) console.log('a11y', x.tag, x.page, `noName=${x.noName.length} imgNoAlt=${x.imgNoAlt.length} lang=${x.lang} h1=${x.h1} noRing=${x.focusNoRing}`);
  console.log('unnamed samples', JSON.stringify([...new Set(out.a11y.flatMap(x => x.noName))].slice(0, 8)));
  fs.writeFileSync(path.join(L.OUT, 'logs', 'a11y-slow.json'), JSON.stringify(out, null, 1)); await br.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
