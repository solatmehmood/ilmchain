// School Admin visual checks (QA run 1 m9, m11, m13): sideways overflow of tables, badge contrast, Guides cards.
// Usage: SA_OUT=<scratch> APP_URL=http://localhost:3013 [WIDTHS=1024,1280] [SHOTS=<dir>] node scripts/qa-knowledge/ad-visual.cjs   (needs the ad-setup.cjs fixture)
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs');
const X = JSON.parse(fs.readFileSync(path.join(L.OUT, 'ad.json'), 'utf8'));
const { chromium } = require(L.PW);
const pages = ['', 'setup', 'students', 'attendance', 'exams', 'online', 'test-schedule', 'test-reports', 'expenses', 'complaints', 'reports', 'siblings', 'ptm', 'guides'];
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const p = await (await br.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  await p.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', X.U.admin.email); await p.waitForTimeout(300); if (await p.inputValue('input[type=email]') === X.U.admin.email) break; }
  await p.fill('input[type=password]', X.password); await p.getByRole('button', { name: /^Sign In$/ }).click();
  await p.waitForURL(u => !/\/login/.test(u.pathname), { timeout: 30000 });
  let bad = 0;
  for (const w of (process.env.WIDTHS || '1024').split(',').map(Number)) {
    await p.setViewportSize({ width: w, height: 1000 });
    for (const s of pages) {
      await p.goto(`${L.APP}/admin${s ? '/' + s : ''}`, { waitUntil: 'networkidle' }); await p.waitForTimeout(2200);
      if (process.env.CSS) { await p.addStyleTag({ path: process.env.CSS }); await p.waitForTimeout(500); }
      const found = await p.evaluate(() => {
        const out = [];
        for (const e of document.querySelectorAll('#content *')) {
          if (!e.clientWidth || e.scrollWidth - e.clientWidth <= 2) continue;
          if (!['auto', 'scroll'].includes(getComputedStyle(e).overflowX) || !e.querySelector('table, [style*="grid"], .ts-grid')) continue;
          out.push(`${e.tagName}.${e.className} by ${e.scrollWidth - e.clientWidth}px  [${(e.innerText || '').replace(/\s+/g, ' ').slice(0, 70)}]`);
        }
        const dw = document.documentElement.scrollWidth - innerWidth; if (dw > 2) out.push(`page overflows by ${dw}px`);
        return out;
      });
      found.forEach(f => { bad++; console.log(`${w} /admin/${s}  ${f}`); });
      if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, `${w}-${s || 'overview'}.png`), fullPage: true });
    }
  }
  console.log(`SUMMARY overflow=${bad}`); await br.close();
})().catch(e => { console.error(e.message); process.exit(1); });
