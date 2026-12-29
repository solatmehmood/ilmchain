// Retest of the Day 1 fixes on the LOCAL database (dev server :3011). Writes nothing: school create is intercepted.
const fs = require('fs'), path = require('path');
const A = require('../../qa-knowledge/ad-cases/lib.cjs');
const APP = process.env.APP || 'http://localhost:3011';
const env = Object.fromEntries(fs.readFileSync(path.resolve(__dirname, '../../../.env.qa.local'), 'utf8').split('\n').filter(l => /^QA_/.test(l)).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^["']|["']$/g, '')]));
const wait = ms => new Promise(z => setTimeout(z, ms)); const out = (ok, id, msg) => console.log(ok ? 'PASS' : 'FAIL', id, msg);
(async () => {
  const { ctx, p } = await A.session('qa-cg-admin1@ilmchain.test');
  await p.goto(APP + '/admin/setup', { waitUntil: 'networkidle' }); await p.locator('.cal-month .cal').waitFor();
  const cal = await p.evaluate(() => { const g = document.querySelector('.cal-month .cal'); const heads = [...g.querySelectorAll('.cal-h')].map(h => Math.round(h.getBoundingClientRect().x)); const days = [...g.querySelectorAll('button.cal-d')]; const bad = days.filter(d => Math.round(d.getBoundingClientRect().x) !== heads[(new Date(d.dataset.date + 'T00:00:00Z').getUTCDay() + 6) % 7]).length; return { cols: getComputedStyle(g).gridTemplateColumns.split(' ').length, oneRow: new Set([...g.querySelectorAll('.cal-h')].map(h => h.getBoundingClientRect().y)).size === 1, bad }; });
  out(cal.cols === 7 && cal.oneRow && !cal.bad, 'D1-02 month calendar', JSON.stringify(cal));
  await p.setViewportSize({ width: 390, height: 800 }); await wait(500);
  out(await p.evaluate(() => getComputedStyle(document.querySelector('.cal-month .cal')).gridTemplateColumns.split(' ').length) === 7, 'D1-02 phone width', '7 columns at 390px');
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.goto(APP + '/admin/test-schedule', { waitUntil: 'networkidle' }); await wait(1500);
  const btn = p.locator('button').filter({ hasText: /^\s*Calendar\s*$/ }); if (await btn.count()) await btn.first().click(); await wait(800);
  const wk = await p.evaluate(() => { const g = document.querySelector('.cal:has(>.cal-head)'); return g && getComputedStyle(g).gridTemplateColumns.split(' ').length; });
  out(wk === 6 || wk === 7, 'D1-02 tests grid unchanged', 'columns ' + wk);
  const ids = (await A.api(ctx, 'GET', '/api/admin/students')).json.students.slice(0, 2).map(x => x.id);
  const r = await A.api(ctx, 'POST', '/api/admin/families', { parent: { name: 'Retest Parent', phone: '+92 300 0000000', email: 'retest..parent@ilmchain.test' }, student_ids: ids, portal: true });
  out(r.status === 400 && /valid email/i.test(JSON.stringify(r.json)), 'D1-04 bad email refused', `${r.status} ${JSON.stringify(r.json).slice(0, 120)}`);
  await p.goto(APP + '/admin/setup?tab=classes', { waitUntil: 'networkidle' }); await wait(1500);
  const sec = (await p.locator('body').innerText()).match(/\d+ sections? · \d+ students/); out(!!sec && !/\b1 sections\b/.test(sec[0]), 'D1-06 section wording', sec && sec[0]);
  // D1-03: while a save is pending, leaving the page is held.
  await p.goto(APP + '/admin/timetable', { waitUntil: 'networkidle' }); await wait(1500);
  await p.route('**/api/admin/timetable**', async route => route.request().method() === 'GET' ? route.continue() : void 0);
  const edit = p.locator('button:visible').filter({ hasText: /(Add|Edit) Timetable/i });
  if (await edit.count()) {
    await edit.first().click(); await wait(900);
    const held = () => p.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
    const before = await held(); await p.locator('button:visible').filter({ hasText: /Save Timetable/ }).click(); await wait(800);
    const saving = await p.locator('button:visible').filter({ hasText: /Saving/ }).count(); const during = await held();
    out(!before && saving && during, 'D1-03 leave warning', `idle ${before}, saving ${saving}, held ${during}`);
  } else out(false, 'D1-03 leave warning', 'no timetable button on this school');
  const own = await A.session('qa-cg-owner@ilmchain.test'); await own.p.goto(APP + '/owner/staff', { waitUntil: 'networkidle' }); await wait(2000);
  const t = await own.p.locator('body').innerText(); out(!/principal/i.test(t) && /School Admin/.test(t), 'D1-06 owner wording', (t.match(/(Every campus has[^\n]*|campus[^\n]*without[^\n]*)/) || [''])[0]);
  const sa = await (await require(A.L ? A.L.PW : require('../../qa-knowledge/sa-lib.cjs').PW).chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true })).newPage({ viewport: { width: 1440, height: 900 } });
  await sa.goto(APP + '/login', { waitUntil: 'networkidle' }); await sa.fill('input[type=email]', env.QA_SUPERADMIN_EMAIL); await sa.fill('input[type=password]', env.QA_SUPERADMIN_PASSWORD); await sa.keyboard.press('Enter'); await sa.waitForURL(u => !u.pathname.endsWith('/login'));
  await sa.route('**/api/super-admin/schools', route => route.request().method() === 'POST' ? route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ ok: true, school: {}, onboarding: { emailStatus: { status: 'queued', provider: 'unconfigured' } } }) }) : route.continue());
  await sa.goto(APP + '/super-admin/schools', { waitUntil: 'networkidle' }); await sa.getByRole('button', { name: /Add School/i }).first().click(); await wait(800);
  for (const [n, v] of [['name', 'Retest Only School'], ['city', 'Lahore'], ['ownerName', 'Retest Owner'], ['ownerPhone', '+92 300 0000000'], ['admin', 'retest.owner@ilmchain.test'], ['amount', '5000']]) await sa.locator(`#school-form input[name=${n}]`).fill(v);
  await sa.evaluate(() => { window.__t = []; new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => n.innerText && window.__t.push(n.innerText.replace(/\s+/g, ' '))))).observe(document.body, { childList: true, subtree: true }); });
  await sa.getByRole('button', { name: 'Create school' }).click(); await wait(4000);
  const s = (await sa.evaluate(() => window.__t.join('\n'))); await sa.screenshot({ path: '/tmp/claude-1000/s/045131075099/scratchpad/toast.png' }); out(/onboarding email not sent/i.test(s) && !/being sent/i.test(s), 'D1-05 toast truth', s.slice(0, 300));
  process.exit(0);
})().catch(e => { console.error(e.message.slice(0, 500)); process.exit(1); });
