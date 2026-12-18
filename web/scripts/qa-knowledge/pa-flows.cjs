// Parent UI flows on the local DB (writes: one complaint per run). Prints OBS lines for QA to judge; judge against the DB with pa-verify.
// Usage: SA_OUT=<dir with pa.json> APP_URL=http://localhost:3014 [STEPS=regex] node scripts/qa-knowledge/pa-flows.cjs
const fs = require('fs'), path = require('path');
const L = require('./sa-lib.cjs'); const { chromium } = require(L.PW);
const F = JSON.parse(fs.readFileSync(path.join(L.OUT, 'pa.json'), 'utf8'));
const SHOTS = path.join(L.OUT, 'shots'); fs.mkdirSync(SHOTS, { recursive: true });
const ONLY = process.env.STEPS ? new RegExp(process.env.STEPS) : null;
const obs = (s, m) => console.log(`OBS [${s}] ${m}`);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { window.__toasts = []; const seen = new WeakSet(); setInterval(() => document.querySelectorAll('#toasts .toast').forEach(t => { if (!seen.has(t)) { seen.add(t); window.__toasts.push(t.innerText.replace(/\n+/g, ' | ')); } }), 50); });
  const p = await ctx.newPage(); const bad = [];
  p.on('console', m => { if (m.type() === 'error') bad.push(`console ${m.text().slice(0, 200)}`); });
  p.on('pageerror', e => bad.push(`pageerror ${String(e).slice(0, 200)}`));
  p.on('response', r => { if (r.status() >= 400) bad.push(`http ${r.status()} ${r.request().method()} ${r.url().replace(L.APP, '')}`); });
  const go = async r => { await p.goto(`${L.APP}/parent${r}`, { waitUntil: 'networkidle' }); await p.locator('#content').waitFor(); await p.waitForTimeout(400); };
  const content = async () => (await p.locator('#content').innerText()).replace(/\n+/g, ' | ');
  const drawer = async () => { await p.locator('.d-body').first().waitFor({ timeout: 5000 }).catch(() => {}); return (await p.locator('.d-head, .d-body, .d-foot').allInnerTexts()).join(' || ').replace(/\n+/g, ' | '); };
  const closeDrawer = async () => { await p.keyboard.press('Escape'); await p.waitForTimeout(500); };
  const toasts = async () => (await p.evaluate(() => window.__toasts.splice(0)));
  const step = async (name, fn) => { if (ONLY && !ONLY.test(name)) return; try { await fn(); } catch (e) { console.log(`ERR [${name}] ${String(e).slice(0, 300)}`); } };
  await p.goto(`${L.APP}/${F.A.slug}/login`);
  await p.fill('input[type=email]', F.U.p1.email); await p.fill('input[type=password]', F.password);
  await p.getByRole('button', { name: /sign in/i }).click(); await p.waitForURL(/\/parent/, { timeout: 20000 });

  await step('report-terms', async () => {
    await go('/report-card');
    for (const t of ['Mid-Term', 'Final Term']) { await p.locator('#content').getByText(t, { exact: true }).first().click(); await p.waitForTimeout(300); obs('report-' + t, (await content()).split('First Term | Mid-Term | Final Term')[1]?.slice(0, 900)); }
    await p.screenshot({ path: path.join(SHOTS, 'report-final.png') });
  });
  await step('tests-results', async () => {
    await go('/tests'); await p.getByRole('tab', { name: /Test Results/ }).click(); await p.waitForTimeout(300);
    obs('tests-results', (await content()).split('Test Results')[2]?.slice(0, 500) + ' // full: ' + (await p.locator('table').last().innerText()).replace(/\n+/g, ' | '));
    await p.locator('tr.click').first().click(); obs('tests-results-drawer', (await drawer()).slice(0, 700)); await closeDrawer();
  });
  await step('fees', async () => {
    await go('/fees');
    await p.locator('tr.click').first().click(); const d = await drawer(); obs('voucher-drawer', d.slice(0, 1800)); await p.screenshot({ path: path.join(SHOTS, 'voucher.png') }); await closeDrawer();
    await p.getByRole('tab', { name: /Payment Receipts/ }).click().catch(() => p.getByText('Payment Receipts').first().click()); await p.waitForTimeout(300);
    obs('receipts', (await content()).split('Payment Receipts')[2]?.slice(0, 600));
    await p.locator('tr.click').first().click(); obs('receipt-drawer', (await drawer()).slice(0, 1200)); await p.screenshot({ path: path.join(SHOTS, 'receipt.png') }); await closeDrawer();
    await p.getByRole('button', { name: /^Export/ }).first().click(); obs('export-drawer', (await drawer()).slice(0, 500));
    const dl = p.waitForEvent('download', { timeout: 8000 }); await p.getByRole('button', { name: /Download CSV/ }).click(); const f = await dl; const fp = path.join(L.OUT, f.suggestedFilename()); await f.saveAs(fp); obs('export-file', `${f.suggestedFilename()} ${fs.statSync(fp).size}B toasts=${JSON.stringify(await toasts())}`);
    const dl2 = p.waitForEvent('popup', { timeout: 5000 }).catch(() => null); await p.getByRole('button', { name: /Download PDF/ }).click(); obs('fees-pdf', `popup=${!!(await dl2)} toasts=${JSON.stringify(await toasts())}`);
  });
  await step('children', async () => {
    for (const nm of ['Bisma', 'Danish']) {
      await go(''); await p.locator('.cb-kid', { hasText: nm }).first().click(); await p.waitForTimeout(400);
      obs('child-' + nm + '-overview', (await content()).split('Fees Paid')[1]?.slice(0, 260));
      for (const [lbl, r] of [['Daily Diary', 'diary'], ['Online Classes', 'online'], ['Parent Meetings', 'ptm'], ['Report Card', 'report'], ['Tests And Exams', 'tests'], ['Fees And Receipts', 'fees']]) { await p.locator('#sidebar').getByText(lbl).first().click(); await p.waitForTimeout(600); const c = await content(); obs(`child-${nm}-${r}`, (c.split('Fees Paid')[1] ?? c).slice(0, 420)); }
    }
  });
  await step('complaint', async () => {
    await go('/complaints'); await toasts();
    await p.getByRole('button', { name: /Submit Complaint/ }).first().click(); await drawer();
    await p.getByRole('button', { name: /^Submit$/ }).click(); await p.waitForTimeout(300);
    obs('complaint-empty', `form-error=${await p.locator('.form-error.show').allInnerTexts()} toasts=${JSON.stringify(await toasts())} invalid=${await p.locator('.invalid').count()}`);
    await p.locator('input[name=subject]').fill('QA-Test ' + 'S'.repeat(200)); await p.locator('textarea[name=body]').fill('QA-Test <img src=x onerror=window.__xss=1> ' + 'D'.repeat(2100));
    await p.getByRole('button', { name: /^Submit$/ }).click(); await p.waitForTimeout(1500);
    obs('complaint-sent', `toasts=${JSON.stringify(await toasts())} drawerOpen=${await p.locator('.d-body').count()} xss=${await p.evaluate(() => window.__xss)}`);
    obs('complaint-list', (await content()).split('Complaints And Feedback')[1]?.slice(0, 700));
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(500); obs('complaint-after-reload', (await content()).slice(0, 900));
    await p.locator('tr.click').first().click(); obs('complaint-drawer', (await drawer()).slice(0, 500)); await closeDrawer();
  });
  await step('bell', async () => {
    await go(''); await p.locator('#bell-btn, .bell, [data-action=bell]').first().click().catch(async () => { await p.locator('header button').filter({ has: p.locator('svg') }).nth(1).click(); });
    await p.waitForTimeout(400); obs('bell', (await p.locator('#bell-menu').innerText().catch(() => 'no #bell-menu')).replace(/\n+/g, ' | ').slice(0, 800));
  });
  console.log(`TELEMETRY ${bad.length}\n` + [...new Set(bad)].join('\n'));
  await b.close();
})().catch(e => { console.error('FLOWS FAIL', e.stack); process.exit(1); });
