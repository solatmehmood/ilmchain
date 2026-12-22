// Phase 1: create a school through the real Super Admin Add School drawer on STAGING.
// Usage: node scripts/staging-qa/seed-school-ui.cjs <A|B|NEG>
// Credentials are kept in memory / env-file only, never written to OUT.
const fs = require('fs'), path = require('path');
const L = require('./lib.cjs'); const g = L.guard('seed-school-ui');
const SCH = {
  A: { name: 'Al-Hira Grammar School', slug: 'alhira', city: 'Faisalabad', address: 'Plot 21, Canal Road, Faisalabad', tag: 'alhira-owner', plan: 'Growth', students: 320, multi: 0 },
  B: { name: 'Roshan Education Network', slug: 'roshan', city: 'Lahore', address: '14-B, Main Boulevard Gulberg III, Lahore', tag: 'roshan-owner', plan: 'Enterprise', students: 1150, multi: 3 },
};
(async () => {
  const mode = process.argv[2] || 'A'; const browser = await L.launch(); const ctx = await L.newContext(browser, { viewport: { width: 1440, height: 900 } });
  const { page, errs } = await L.uiLogin(ctx, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  const shot = n => page.screenshot({ path: path.join(L.OUT, 'shots', `p1-${n}.png`) });
  await page.goto(g.app + '/super-admin/schools', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Add School/ }).first().click(); await page.waitForTimeout(800);
  const fill = async (sel, v) => { await page.fill(sel, v); };
  if (mode === 'NEG') {
    await page.fill('input[name=name]', 'Bad Email School'); await page.fill('input[name=city]', 'Lahore'); await page.fill('input[name=admin]', 'not-an-email');
    await page.locator('#school-form').evaluate(f => f.requestSubmit()); await page.waitForTimeout(600);
    L.log('INFO', 'neg', 'bad e-mail msg: ' + (await page.locator('.form-error, .ferr, [role=alert]').allInnerTexts()).join(' | ').slice(0, 200)); await shot('neg-bad-email'); await browser.close(); return;
  }
  const s = SCH[mode];
  await fill('input[name=name]', s.name); await fill('input[name=slug]', s.slug); await fill('input[name=city]', s.city); await fill('input[name=address]', s.address);
  await fill('input[name=admin]', L.plus(s.tag)); await page.selectOption('select[name=plan]', { label: new RegExp('^' + s.plan) }.label ? undefined : undefined).catch(() => {});
  const opts = await page.locator('select[name=plan] option').allInnerTexts(); const want = opts.find(o => o.startsWith(s.plan)); await page.selectOption('select[name=plan]', { label: want });
  await fill('input[name=students]', String(s.students));
  await page.selectOption('select[name=status]', 'Active');
  if (s.multi) { await page.getByText('Multi-Campus Network').click(); await fill('input[name=campCount]', String(s.multi)); }
  await shot(mode + '-form');
  await page.locator('#school-form').evaluate(f => f.requestSubmit()); await page.waitForTimeout(6000); await shot(mode + '-after');
  const txt = (await page.locator('body').innerText()).replace(/(Temporary password|temp(orary)? pass\w*)[^\n]*\n?[^\n]*/gi, '$1 [redacted]');
  fs.writeFileSync(path.join(L.OUT, `p1-${mode}-after.txt`), txt.slice(0, 4000));
  L.log('INFO', 'seed-ui', `${mode} submitted; console errors: ${errs.length} ${errs.join(' | ').slice(0, 300)}`);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
