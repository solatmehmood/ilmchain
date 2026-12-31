// Read-only: every page per role with the BROWSER clock at 5 Jan 2027 (server date is not moved). Lists month text, dropdown values and what each month picker opens on.
const fs = require('fs'), path = require('path'); const { L, logins, wait, shot } = require('./common.cjs'); const g = L.guard('jan-pickers');
const R = 'src/app/(portal)'; const pages = role => ['', ...fs.readdirSync(path.join(L.WEB, R, role), { withFileTypes: true }).filter(d => d.isDirectory() && !/\[|guides|settings/.test(d.name)).map(d => '/' + d.name)].map(x => '/' + role + x);
const RE = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)[a-z]* 20\d\d\b|\b20\d\d-\d\d\b|NaN|Invalid Date|undefined/g;
(async () => {
  const u = logins(); const b = await L.launch(); const out = [];
  for (const [key, role] of [['A_OWNER', 'owner'], ['A_ADMIN1', 'admin'], ['A_ACCT1', 'accountant'], ['A1_T1', 'teacher'], ['A1_P1', 'parent']].filter(x => !process.argv[2] || x[1] === process.argv[2])) {
    const c = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    try {
      const { page: p } = await L.uiLogin(c, '/crescent-model/login', u[key + '_EMAIL'], u[key + '_PW']);
      await c.route('**/api/**', r => r.request().method() === 'GET' ? r.fallback() : r.abort());
      await p.clock.setFixedTime(new Date('2027-01-05T10:00:00+05:00'));
      for (const url of pages(role)) {
        const errs = []; const on = e => errs.push(e.message.slice(0, 100)); p.on('pageerror', on);
        await p.goto(g.app + url, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await wait(3500);
        const main = p.locator('#content'); const text = await main.innerText().catch(() => '');
        const found = [...new Set(text.match(RE) || [])].slice(0, 12);
        const drops = (await main.locator('.ss-wrap:visible, select:visible').evaluateAll(els => els.map(e => e.tagName === 'SELECT' ? e.selectedOptions[0]?.textContent : e.innerText.split('\n')[0]))).filter(Boolean);
        const pickers = []; const trig = main.locator('button[aria-label*="onth"]:visible');
        for (let i = 0; i < await trig.count(); i++) { const label = (await trig.nth(i).innerText()).trim(); await trig.nth(i).click().catch(() => {}); await wait(600); const head = await p.locator('body').evaluate(el => [...el.querySelectorAll('.card .row-between')].filter(x => x.offsetParent).map(x => x.innerText.replace(/\s+/g, ' ').trim()).filter(t => /20\d\d/.test(t)).pop() || ''); await shot(p, `jan-${role}${url.split('/')[2] || ''}-picker`); pickers.push(`"${label}" opens ${head}`); await p.keyboard.press('Escape'); await main.locator('.page-head, h1').first().click().catch(() => {}); await wait(300); }
        await shot(p, `jan-${url.slice(1).replace('/', '-')}`);
        const row = { url, found, drops, pickers, errs, login: /Sign In To/.test(text) }; out.push(row); console.log(JSON.stringify(row)); p.off('pageerror', on);
      }
    } catch (e) { console.log(key, 'FAIL', e.message.split('\n')[0]); }
    await c.close();
  }
  fs.writeFileSync(path.join(L.OUT, 'jan-pickers.json'), JSON.stringify(out, null, 1)); await b.close();
})();
