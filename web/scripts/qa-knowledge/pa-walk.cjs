// Parent operator walk (read-only): sign in, open every parent page as each child, print page text, save screenshots, record console/network errors.
// Usage: SA_OUT=<dir with pa.json> APP_URL=http://localhost:3014 node scripts/qa-knowledge/pa-walk.cjs
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { chromium } = require(L.PW);
const F = JSON.parse(fs.readFileSync(path.join(L.OUT, 'pa.json'), 'utf8'));
const SHOTS = path.join(L.OUT, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const PAGES = [['overview', ''], ['fees', '/fees'], ['diary', '/diary'], ['online', '/online'], ['tests', '/tests'], ['report', '/report-card'], ['complaints', '/complaints'], ['ptm', '/ptm'], ['guides', '/guides'], ['settings', '/settings']];
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const bad = [];
  p.on('console', m => { if (m.type() === 'error') bad.push(`console ${new URL(p.url()).pathname} ${m.text().slice(0, 220)}`); });
  p.on('pageerror', e => bad.push(`pageerror ${new URL(p.url()).pathname} ${String(e).slice(0, 220)}`));
  p.on('response', r => { if (r.status() >= 400) bad.push(`http ${r.status()} ${r.url().replace(L.APP, '')}`); });
  await p.goto(`${L.APP}/${F.A.slug}/login`);
  await p.fill('input[type=email]', F.U.p1.email);
  await p.fill('input[type=password]', F.password);
  await p.getByRole('button', { name: /sign in/i }).click();
  await p.waitForURL(/\/parent/, { timeout: 20000 });
  console.log('LANDING', new URL(p.url()).pathname);
  for (const [name, route] of PAGES) {
    await p.goto(`${L.APP}/parent${route}`, { waitUntil: 'networkidle' });
    await p.locator('#content').waitFor();
    if (name !== 'settings' && name !== 'guides') await p.getByText('QA-Test').first().waitFor({ timeout: 10000 }).catch(() => {});
    const t = (await p.locator('#content').innerText()).replace(/\n+/g, ' | ');
    console.log(`\n### ${name} :: ${t.slice(0, 1800)}`);
    if (name === 'overview') console.log('SIDEBAR :: ' + (await p.locator('#sidebar').innerText()).replace(/\n+/g, ' | '));
    await p.waitForTimeout(0);
    await p.screenshot({ path: path.join(SHOTS, `d-${name}.png`), animations: 'disabled' });
  }
  console.log(`\nTELEMETRY ${bad.length}\n` + [...new Set(bad)].join('\n'));
  await b.close();
})().catch(e => { console.error('WALK FAIL', e.stack); process.exit(1); });
