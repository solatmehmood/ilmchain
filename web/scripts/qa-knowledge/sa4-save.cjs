// Run 4 valid-save flows with reload: Add Exception (QA-Test School One), Settings profile (name/phone). Restored by qa:run snapshot. Local DB only; no mail.
const { guard } = require('./_guard.cjs'); guard('sa4-save');
const L = require('./sa-lib.cjs'); const { sb, ok, bad, info } = L; const { chromium } = require(L.PW);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true }); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('response', r => r.status() >= 400 && errs.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(L.APP, '')));
  try {
    await p.goto(L.APP + '/login', { waitUntil: 'networkidle' }); await p.fill('input[type=email]', process.env.QA_SUPERADMIN_EMAIL); await p.fill('input[type=password]', process.env.QA_SUPERADMIN_PASSWORD); await p.keyboard.press('Enter'); await p.waitForURL(/super-admin/, { timeout: 30000 }); await p.waitForTimeout(2500);
    await p.goto(L.APP + '/super-admin/billing', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500); await p.locator('button:has-text("Add Exception")').first().click(); await p.waitForSelector('.drawer.open');
    await p.locator('.drawer.open select').first().selectOption({ label: 'QA-Test School One' }); await p.locator('.drawer.open select').nth(1).selectOption({ index: 1 }); await p.locator('.drawer.open input[type=text], .drawer.open input:not([type])').first().fill('QA-Test exception reason');
    await p.locator('.drawer.open button:has-text("Save Exception")').last().click(); await p.waitForTimeout(1800); const t = await p.locator('.toast').allInnerTexts(); info('exc', `toasts ${JSON.stringify(t)} count ${t.length}`);
    info('exc', `KPI/list after add: ${(await p.locator('#content').innerText()).replace(/\s+/g, ' ').match(/School Exceptions.{0,260}/)?.[0]}`);
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(3000); const txt = (await p.locator('#content').innerText()).replace(/\s+/g, ' '); (/QA-Test exception reason/.test(txt) ? ok : bad)('exc', 'exception visible after reload'); info('exc', `after reload: ${txt.match(/School Exceptions.{0,300}/)?.[0]}`);
    const del = p.locator('button[title*="emove"], button[aria-label*="emove"]'); info('exc', `remove controls ${await del.count()}`);
    // settings
    await p.goto(L.APP + '/super-admin/settings', { waitUntil: 'networkidle' }); await p.waitForTimeout(2500); const nm = p.locator('#content input[type=text]').first(), ph = p.locator('#content input[type=tel]').first(); const old = [await nm.inputValue(), await ph.inputValue()];
    await nm.fill('QA Super Admin Z'); await ph.fill('+92 300 1234567'); await p.locator('#content button:has-text("Save Changes")').click(); await p.waitForTimeout(2000); info('settings', `toasts ${JSON.stringify(await p.locator('.toast').allInnerTexts())}`);
    await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(3000); const now = [await p.locator('#content input[type=text]').first().inputValue(), await p.locator('#content input[type=tel]').first().inputValue()]; (now[0] === 'QA Super Admin Z' && now[1] === '+92 300 1234567' ? ok : bad)('settings', `persisted after reload ${JSON.stringify(now)} (was ${JSON.stringify(old)})`);
    info('settings', `topbar name after save: ${await p.locator('.topbar').innerText().then(x => x.replace(/\s+/g, ' ').slice(-60))}`);
    // phone bad input
    for (const v of ['abc', '1'.repeat(41), '<script>1</script>']) { await p.locator('#content input[type=tel]').first().fill(v); await p.locator('#content button:has-text("Save Changes")').click(); await p.waitForTimeout(1200); info('settings', `phone="${v.slice(0, 12)}" toasts ${JSON.stringify(await p.locator('.toast').allInnerTexts())} err=${(await p.locator('#content .form-error.show, #content [class*=error]').allInnerTexts()).join('|').slice(0, 80)}`); await p.reload({ waitUntil: 'networkidle' }); await p.waitForTimeout(2000); }
  } catch (e) { bad('harness', e.message.slice(0, 250)); } finally { info('final', `errors ${JSON.stringify(errs)}`); await b.close(); }
})();
