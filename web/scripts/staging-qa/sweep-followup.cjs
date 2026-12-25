// Re-check sweep findings by hand: PDF buttons (download / popup / print) and Escape + Save on the Edit School drawer. Writes blocked.
const L = require('./lib.cjs'), U = require('./users.cjs'); L.guard('sweep-followup');
(async () => {
  const br = await L.launch();
  const open = async (login, cred) => { const c = await L.newContext(br, { viewport: { width: 1440, height: 900 }, acceptDownloads: true }); await c.addInitScript(() => { window.__print = 0; window.print = () => window.__print++; }); await L.uiLogin(c, login, cred.email, cred.pw); const p = c.pages()[0]; await p.waitForTimeout(4000); return p; };
  const app = L.guard('sweep-followup').app;
  const a = await open('/alhira/login', U.get('alhira-admin1'));
  for (const [path, label] of [['students', 'PDF'], ['online', 'PDF'], ['test-schedule', 'PDF'], ['test-reports', 'Export PDF'], ['reports', 'Export All PDF'], ['expenses', 'PDF'], ['complaints', 'PDF']]) {
    await a.goto(`${app}/admin/${path}`, { waitUntil: 'networkidle' }); await a.waitForTimeout(3000);
    const dl = a.waitForEvent('download', { timeout: 15000 }).then(d => 'download ' + d.suggestedFilename()).catch(() => null);
    const pop = a.context().waitForEvent('page', { timeout: 15000 }).then(() => 'popup').catch(() => null);
    await a.getByRole('button', { name: label, exact: true }).first().click().catch(e => console.log('click failed', e.message.split('\n')[0]));
    const [d, q] = await Promise.all([dl, pop]); const printed = await a.evaluate(() => window.__print); const toast = await a.locator('.toast').allInnerTexts();
    console.log('PDF', path, d || q || (printed ? 'print()' : 'NOTHING'), JSON.stringify(toast).slice(0, 80));
  }
  const s = await open('/login', { email: L.env.STAGING_SA_EMAIL, pw: L.env.STAGING_SA_PASSWORD });
  await s.route('**/api/**', r => r.request().method() === 'GET' ? r.continue() : r.abort());
  await s.goto(`${app}/super-admin/schools`, { waitUntil: 'networkidle' }); await s.waitForTimeout(3000);
  const drawer = () => s.locator('.drawer:visible, [role=dialog]:visible').count();
  await s.locator('button[aria-label*="Edit" i], button[title*="Edit" i]').first().click(); await s.waitForTimeout(1500);
  console.log('EDIT drawers open', await drawer());
  await s.keyboard.press('Escape'); await s.waitForTimeout(1000); console.log('EDIT after Escape', await drawer());
  if (!(await drawer())) { await s.locator('button[aria-label*="Edit" i], button[title*="Edit" i]').first().click(); await s.waitForTimeout(1500); }
  const save = s.getByRole('button', { name: 'Save Changes' }).last(); console.log('SAVE disabled', await save.isDisabled(), 'visible', await save.isVisible(), JSON.stringify(await save.boundingBox()));
  await save.click({ trial: true, timeout: 5000 }).then(() => console.log('SAVE clickable')).catch(e => console.log('SAVE not clickable', e.message.split('\n').slice(0, 6).join(' | ').slice(0, 300)));
  await br.close();
})().catch(e => { console.error('CRASH', e.message.split('\n')[0]); process.exit(1); });
