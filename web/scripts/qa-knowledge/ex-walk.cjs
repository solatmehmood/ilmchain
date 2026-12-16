// Executive operator walk (read-only): real login, every page + tab + campus level, viewport screenshots, visible text, numbers, telemetry.
// Usage: SA_OUT=<scratch> APP_URL=http://localhost:3013 node scripts/qa-knowledge/ex-walk.cjs   (needs ex-setup.cjs fixture)
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs');
const X = JSON.parse(fs.readFileSync(path.join(L.OUT, 'ex.json'), 'utf8'));
const { chromium } = require(L.PW);
const dir = path.join(L.OUT, 'walk'); fs.mkdirSync(dir, { recursive: true });
(async () => {
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const p = await br.newPage({ viewport: { width: 1440, height: 900 } });
  const tele = []; let where = 'login';
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') tele.push(`${where} console.${m.type()}: ${m.text().slice(0, 300)}`); });
  p.on('pageerror', e => tele.push(`${where} pageerror: ${String(e).slice(0, 300)}`));
  p.on('response', r => { if (r.status() >= 400) tele.push(`${where} HTTP ${r.status()} ${r.url().replace(L.APP, '')}`); });
  const snap = async name => {
    where = name; await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(1600);
    await p.screenshot({ path: path.join(dir, name + '.png') });
    const t = await p.locator('#content').innerText().catch(() => '<no #content>');
    console.log(`\n##### ${name}  ${p.url().replace(L.APP, '')}\n${t.replace(/\n{2,}/g, '\n').replace(/[\t\n]+/g, ' | ').slice(0, 1900)}`);
    const raw = t.match(/\b(undefined|NaN|null)\b|\[object Object\]/g); if (raw) console.log('RAW-TOKENS', raw);
  };
  const click = async (sel, name) => { where = name; const l = p.locator(sel).first(); if (!await l.count()) { console.log(`\n##### ${name}  CONTROL NOT FOUND: ${sel}`); return false; } await l.click(); await snap(name); return true; };
  const nav = async t => { where = t; await p.locator(`#sidebar [title="${t}"]`).first().click(); };
  await p.goto(`${L.APP}/${X.A.slug}/login`, { waitUntil: 'networkidle' });
  for (let i = 0; i < 10; i++) { await p.fill('input[type=email]', X.U.group.email); await p.waitForTimeout(300); if (await p.inputValue('input[type=email]') === X.U.group.email) break; }
  await p.fill('input[type=password]', X.password); await p.keyboard.press('Enter');
  await p.waitForURL(/executive/, { timeout: 30000 });
  await p.waitForTimeout(2500);
  console.log('sidebar:', (await p.locator('#sidebar').innerText()).replace(/\s+/g, ' '));
  await snap('01-overview');
  await p.goto(L.APP + '/executive/campuses'); await snap('02-campuses');
  if (await click('#content button:has-text("Explore")', '03-campus-L2')) {
    const subs = ['Students', 'Staff', 'Fee', 'Expenses', 'Attendance', 'Results'];
    const txt = await p.locator('#content .sg-stat-click, #content [class*=stat]').allInnerTexts();
    console.log('L2 stat buttons:', JSON.stringify(txt.slice(0, 12)));
    if (await click('#content button[title^="Open Campus Staff CRUD"]', '04-campus-L3-staff')) {
      for (const s of ['Students', 'Fee', 'Expenses', 'Attendance', 'Results']) await click(`#content button.btn:has-text("${s}")`, `05-campus-L3-${s.toLowerCase()}`);
    }
  }
  await p.goto(L.APP + '/executive/staff'); await snap('06-staff');
  await p.goto(L.APP + '/executive/finance'); await snap('07-finance-fees');
  await click('#content button:has-text("Expenses")', '08-finance-expenses');
  await p.goto(L.APP + '/executive/ops'); await snap('09-ops-students');
  await click('#content .segx button:has-text("Staff"), #content button:text-is("Staff")', '10-ops-staff');
  await click('#content .segx button:has-text("Issues"), #content button:text-is("Issues")', '11-ops-issues');
  await p.goto(L.APP + '/executive/complaints'); await snap('12-complaints');
  await p.goto(L.APP + '/executive/notices'); await snap('13-notices');
  await p.goto(L.APP + '/executive/guides'); await snap('14-guides');
  await p.goto(L.APP + '/executive/settings'); await snap('15-settings');
  console.log('\nTELEMETRY ' + tele.length + '\n' + tele.join('\n'));
  await br.close();
})().catch(e => { console.error('WALK FAIL', e.stack); process.exit(1); });
