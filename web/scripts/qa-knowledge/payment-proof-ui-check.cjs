// UI cases for the accountant payment proof (docs/qa-cases/accountant/payment-proof.md). MOCK mode, local only.
// Usage: (npm run dev -> :3010)  APP_URL=http://127.0.0.1:3010 [SHOTS=<dir>] node web/scripts/qa-knowledge/payment-proof-ui-check.cjs
const fs = require('fs'), os = require('os'), path = require('path');
const { guard } = require('./_guard.cjs');
const { app } = guard('payment-proof-ui-check');
const PW = process.env.PLAYWRIGHT_CORE || (process.env.HOME + '/.nvm/versions/node/v26.15.0/lib/node_modules/@playwright/cli/node_modules/playwright-core');
const { chromium } = require(PW);
const SHOTS = process.env.SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'proof-ui-'));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const file = (name, mimeType, buffer) => ({ name, mimeType, buffer });
const results = [];
const ok = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const has = (t, re, m) => { if (!re.test(t)) throw new Error(`${m || 'text missing'}: ${re} not in "${t.slice(0, 160).replace(/\s+/g, ' ')}"`); };
const drawer = page => page.locator('aside.drawer.open');
const toast = (page, re) => page.locator('[role=status], [role=alert]').filter({ hasText: re }).first().waitFor({ timeout: 6000 });

async function run(browser, id, fn) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const page = await ctx.newPage(); const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message.slice(0, 160)));
  try {
    await page.goto(`${app}/beacons/login`, { waitUntil: 'networkidle' });
    await page.locator('input[type=email]').fill('accounts.c1@beacons.edu'); await page.locator('input[type=password]').fill('Beacons@2026');
    await page.locator('button:has-text("Sign In")').click(); await page.waitForURL(u => !/login/.test(u.pathname), { timeout: 30000 });
    await page.goto(app + '/accountant/challans', { waitUntil: 'networkidle' }); await page.waitForSelector('#content');
    await fn(page);
    if (errors.length) throw new Error('console errors: ' + errors.join(' | '));
    results.push([id, true]); console.log('PASS  ' + id);
  } catch (e) {
    results.push([id, false]); console.log('FAIL  ' + id + '  ' + e.message.split('\n')[0] + '  @ ' + page.url());
    await page.screenshot({ path: path.join(SHOTS, id + '.png') }).catch(() => {});
  } finally { await ctx.close(); }
}
const openPay = async (page) => { await page.locator('button[title="Record payment"]').first().click(); await drawer(page).waitFor(); };
const save = (page) => drawer(page).getByRole('button', { name: /Save And issue receipt/i }).click();

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: true });

  await run(browser, 'ACC-PROOF-001', async page => {            // pay without a file: saved, receipt shows "No screenshot"
    await openPay(page); await save(page); await toast(page, /issued/i);
    has(await page.locator('#receipt-doc').innerText(), /Fee receipt/i);
    has(await page.locator('.proof-panel').innerText(), /No screenshot attached/);
    ok(await page.getByRole('button', { name: 'Add proof' }).count() === 1, 'Add proof button');
    ok(await page.getByRole('button', { name: 'View proof' }).count() === 0, 'no View proof yet');
  });
  await run(browser, 'ACC-PROOF-002', async page => {            // pay with a screenshot: attached, viewable
    await openPay(page);
    await drawer(page).locator('input[name=proof]').setInputFiles(file('transfer.png', 'image/png', PNG));
    has(await drawer(page).innerText(), /transfer\.png/);
    ok(await drawer(page).locator('img[alt="Payment proof preview"]').count() === 1, 'preview shown');
    await save(page); await toast(page, /issued/i);
    has(await page.locator('.proof-panel').innerText(), /Screenshot attached/);
    await page.getByRole('button', { name: 'View proof' }).click();
    await page.locator('img[alt="Payment proof"]').waitFor({ timeout: 6000 });
    ok(await page.locator('img[alt="Payment proof"]').evaluate(i => i.naturalWidth > 0), 'proof image decodes');
  });
  await run(browser, 'ACC-PROOF-003', async page => {            // proof panel is not part of the printed receipt
    await openPay(page); await save(page); await toast(page, /issued/i);
    ok(await page.locator('#receipt-doc .proof-panel').count() === 0, 'proof panel outside the receipt document');
    ok(await page.locator('.proof-panel.no-print').count() === 1, 'proof panel has no-print');
  });
  await run(browser, 'ACC-PROOF-004', async page => {            // add later, replace, remove
    await openPay(page); await save(page); await toast(page, /issued/i);
    await page.locator('input[aria-label="Choose payment proof"]').setInputFiles(file('late.png', 'image/png', PNG)); await toast(page, /Proof attached/i);
    has(await page.locator('.proof-panel').innerText(), /Screenshot attached/);
    await page.locator('input[aria-label="Choose payment proof"]').setInputFiles(file('again.png', 'image/png', PNG)); await toast(page, /Proof replaced/i);
    await page.getByRole('button', { name: 'Remove' }).first().click();
    await page.getByRole('button', { name: 'Remove', exact: true }).last().click(); await toast(page, /Proof removed/i);
    has(await page.locator('.proof-panel').innerText(), /No screenshot attached/);
  });
  await run(browser, 'ACC-PROOF-005', async page => {            // invalid files: error, drawer stays, nothing saved
    await openPay(page);
    await drawer(page).locator('input[name=proof]').setInputFiles(file('notes.txt', 'text/plain', Buffer.from('hello')));
    has(await drawer(page).innerText(), /Choose a screenshot/);
    ok(await drawer(page).locator('text=notes.txt').count() === 0, 'bad file not kept');
    await drawer(page).locator('input[name=proof]').setInputFiles(file('big.png', 'image/png', Buffer.concat([PNG, Buffer.alloc(11 * 1024 * 1024)])));
    has(await drawer(page).innerText(), /too large \(max 10 MB\)/);
    await drawer(page).locator('input[name=proof]').setInputFiles(file('empty.png', 'image/png', Buffer.alloc(0)));
    has(await drawer(page).innerText(), /empty/i);
    ok(await drawer(page).count() === 1, 'drawer still open');
  });
  await run(browser, 'ACC-PROOF-006', async page => {            // chosen file can be removed before saving; payment saves with no proof
    await openPay(page);
    await drawer(page).locator('input[name=proof]').setInputFiles(file('x.png', 'image/png', PNG));
    await drawer(page).getByRole('button', { name: 'Remove chosen file' }).click();
    ok(await drawer(page).locator('text=x.png').count() === 0, 'file cleared');
    await save(page); await toast(page, /issued/i);
    has(await page.locator('.proof-panel').innerText(), /No screenshot attached/);
  });
  await run(browser, 'ACC-PROOF-007', async page => {            // a PDF is accepted; a corrupt image fails softly, payment kept
    await openPay(page);
    await drawer(page).locator('input[name=proof]').setInputFiles(file('slip.pdf', 'application/pdf', Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(200, 32)])));
    await save(page); await toast(page, /issued/i);
    has(await page.locator('.proof-panel').innerText(), /Screenshot attached/);
    await page.getByRole('button', { name: 'View proof' }).click(); await page.getByRole('link', { name: 'Open PDF' }).waitFor({ timeout: 6000 });
  });
  await run(browser, 'ACC-PROOF-008', async page => {            // corrupt image: payment still issued, warning toast
    await openPay(page);
    await drawer(page).locator('input[name=proof]').setInputFiles(file('broken.png', 'image/png', Buffer.from('not really a png')));
    await save(page); await toast(page, /issued/i); await toast(page, /could not be uploaded/i);
    has(await page.locator('.proof-panel').innerText(), /No screenshot attached/);
  });
  await run(browser, 'ACC-PROOF-009', async page => {            // phone width: drawer fits, no sideways page scroll
    await page.setViewportSize({ width: 390, height: 800 });
    await openPay(page);
    const box = await drawer(page).boundingBox(); ok(box && box.width <= 391, 'drawer fits 390px');
    ok(!(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)), 'no page-level horizontal scroll');
  });

  await browser.close();
  const failed = results.filter(r => !r[1]).length;
  console.log(`\nSUMMARY: ${results.length - failed}/${results.length} passed` + (failed ? `  (screenshots: ${SHOTS})` : ''));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('ERROR', e.message); process.exit(2); });
