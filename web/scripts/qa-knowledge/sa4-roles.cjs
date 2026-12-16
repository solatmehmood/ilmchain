// Run 4 shared-file regression: each non-SA role logs in, lands, renders one page, bell opens, first "Add ..." drawer keeps Tab inside, no console/http errors. Read-only. Local DB only.
const { guard } = require('./_guard.cjs'); guard('sa4-roles');
const L = require('./sa-lib.cjs'); const { ok, bad, info } = L; const { chromium } = require(L.PW);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
  for (const [role, page] of [['ADMIN', '/admin/students'], ['GROUP', '/executive/staff'], ['ACCOUNTANT', '/accountant/payroll'], ['TEACHER', '/teacher/students'], ['PARENT', '/parent']]) {
    const email = `qa-test-${role.toLowerCase().replace('group', 'group')}@ilmchain.test`, pw = L.TP; if (!email) { info(role, 'no creds'); continue; }
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 100))); p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 100))); p.on('response', r => r.status() >= 400 && errs.push(r.status() + ' ' + r.url().replace(L.APP, '')));
    let landed = false;
    for (const slug of ['qa-test-school-one']) { await p.goto(`${L.APP}/${slug}/login`, { waitUntil: 'networkidle' }).catch(() => {}); if (!(await p.locator('input[type=email]').count())) continue; await p.waitForTimeout(2500); for (let i = 0; i < 8; i++) { await p.fill('input[type=email]', email); await p.waitForTimeout(250); if (await p.inputValue('input[type=email]') === email) break; } await p.fill('input[type=password]', pw); await p.locator('button:has-text("Sign In")').last().click(); await p.waitForTimeout(6000); if (!/login/.test(p.url())) { landed = true; break; } }
    if (!landed) { bad(role, `login failed (${p.url().replace(L.APP, '')})`); await c.close(); continue; }
    info(role, `landing ${p.url().replace(L.APP, '')}`); await p.goto(L.APP + page, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForTimeout(3000); info(role, `page ${page} -> ${p.url().replace(L.APP, '')} content chars ${(await p.locator('#content').innerText().catch(() => '')).length}`);
    const bell = p.locator('.topbar button[aria-label*="otification" i], .topbar .bell, .topbar [class*=bell]').first(); if (await bell.count()) { await bell.click(); await p.waitForTimeout(500); await p.keyboard.press('Escape'); }
    const add = p.locator('#content button:has-text("Add")').first(); if (await add.count()) { await add.click(); await p.waitForTimeout(900); if (await p.locator('.drawer.open').count()) { let out = 0; for (let i = 0; i < 30; i++) { await p.keyboard.press('Tab'); if (!(await p.evaluate(() => !!document.activeElement?.closest('.drawer.open')))) out++; } (out === 0 ? ok : bad)(role, `drawer Tab x30 left drawer ${out}x`); await p.keyboard.press('Escape'); await p.waitForTimeout(500); const dsc = p.locator('button:has-text("Discard")'); if (await dsc.count()) await dsc.last().click(); } else info(role, 'Add opened no drawer'); } else info(role, 'no Add button on page');
    (errs.length ? bad : ok)(role, `console/http errors: ${JSON.stringify(errs.slice(0, 5))}`); await c.close();
  }
  await b.close();
})();
