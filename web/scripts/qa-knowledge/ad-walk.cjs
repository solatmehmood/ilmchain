// School Admin read-only walk (operator walk): every /admin page as one fixture user, viewport screenshot + visible text + console/network errors.
// Usage: SA_OUT=<scratch with ad.json> APP_URL=http://localhost:3013 [WHO=admin|adminNew] [SLUG=qa-test-admin] [W=1440] node scripts/qa-knowledge/ad-walk.cjs
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs');
const X = JSON.parse(fs.readFileSync(path.join(L.OUT, 'ad.json'), 'utf8'));
const { chromium } = require(L.PW);
const WHO = process.env.WHO || 'admin', SLUG = process.env.SLUG || X.A.slug, W = +(process.env.W || 1440);
const DIR = path.join(L.OUT, `walk-${WHO}-${W}`); fs.mkdirSync(DIR, { recursive: true });
const PAGES = ['', 'setup', 'students', 'siblings', 'attendance', 'online', 'test-schedule', 'test-reports', 'exams', 'ptm', 'reports', 'expenses', 'complaints', 'guides', 'settings'];
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const c = await br.newContext({ viewport: { width: W, height: W < 500 ? 812 : 1000 } }), p = await c.newPage();
  let bag = [];
  p.on('console', m => { if (m.type() === 'error') bag.push('console: ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => bag.push('pageerror: ' + String(e).slice(0, 300)));
  p.on('response', r => { if (r.status() >= 400) bag.push(`http ${r.status()} ${r.request().method()} ${r.url().replace(L.APP, '')}`); });
  await p.goto(`${L.APP}/${SLUG}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', X.U[WHO].email); await p.waitForTimeout(300); if (await p.inputValue('input[type=email]') === X.U[WHO].email) break; }
  await p.fill('input[type=password]', X.password); await p.keyboard.press('Enter');
  await p.waitForURL(u => !/\/login/.test(u.pathname), { timeout: 30000 });
  console.log('LANDED', new URL(p.url()).pathname);
  for (const s of PAGES) {
    bag = [];
    await p.goto(`${L.APP}/admin${s ? '/' + s : ''}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(2200);
    const n = s || 'overview';
    await p.screenshot({ path: path.join(DIR, n + '.png') });
    const txt = (await p.locator('#content').innerText().catch(() => p.locator('body').innerText())).replace(/\n{2,}/g, '\n').replace(/[\t ]*\n[\t ]*/g, ' | ');
    const of = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    console.log(`\n##### /admin/${s} overflow=${of}\n${txt.slice(0, +(process.env.CHARS || 1300))}`);
    for (const b of [...new Set(bag)]) console.log('  !! ' + b);
  }
  await br.close();
})().catch(e => { console.error('WALK FAIL', e.message); process.exit(1); });
