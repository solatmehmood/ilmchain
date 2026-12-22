// Phase 2 helper: open one page as one seeded user, save a screenshot + visible text/controls summary. Usage: node p2-peek.cjs <slug> <tag> <path> <shotName>
const L = require('./lib.cjs'); const U = require('./users.cjs'); L.guard('p2-peek');
(async () => {
  const [slug, tag, p, name] = process.argv.slice(2);
  const b = await L.launch(); const ctx = await U.session(b, slug, tag); const page = ctx.pages()[0]; const APP = L.guard('peek').app;
  const errs = []; page.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 120))); page.on('pageerror', e => errs.push('pageerror ' + e.message.slice(0, 120)));
  await page.goto(APP + p, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {}); await page.waitForTimeout(2500);
  const info = await page.evaluate(() => ({ url: location.pathname, h: (document.querySelector('#content')?.innerText || '').replace(/\s+/g, ' ').slice(0, 500), btn: document.querySelectorAll('#content button,#content input,#content select,#content a').length }));
  require('fs').mkdirSync(L.OUT + '/shots', { recursive: true }); await page.screenshot({ path: `${L.OUT}/shots/${name}.png`, fullPage: true });
  console.log(JSON.stringify(info), 'errs', JSON.stringify(errs)); await b.close();
})().catch(e => { console.error(e.message); process.exit(1); });
