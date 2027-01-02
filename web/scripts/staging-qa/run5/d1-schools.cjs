// Day 1: Super Admin creates Schools A, B, C in the real Add School drawer. Usage: node d1-schools.cjs
const path = require('path');
const { L, mail, save, logins, wait, shot, choose } = require('./common.cjs');
const g = L.guard('d1-schools');
const SCHOOLS = [
  { key: 'A', name: 'Crescent Model School', slug: 'crescent-model', city: 'Lahore', address: '42-C, Main Boulevard, Johar Town, Lahore', owner: 'Tariq Mehmood', phone: '+92 300 4182637', alias: 'crescent.owner', amount: 85000, cycle: 'Monthly', students: 900, campuses: 3 },
  { key: 'B', name: 'Margalla Heights School', slug: 'margalla-heights', city: 'Islamabad', address: 'House 18, Street 7, Sector F-10/3, Islamabad', owner: 'Ayesha Siddiqui', phone: '+92 333 5126840', alias: 'margalla.owner', amount: 420000, cycle: 'Yearly', students: 350, campuses: 1 },
  { key: 'C', name: 'Riverside Learning Academy', slug: 'riverside-academy', city: 'Multan', address: '7-A, Bosan Road, Gulgasht Colony, Multan', owner: 'Imran Qureshi', phone: '+92 301 7349215', alias: 'riverside.owner', amount: 18000, cycle: 'Monthly', students: 80, campuses: 1 },
  { key: 'D', name: 'Green Valley Public School', slug: 'green-valley', city: 'Faisalabad', address: '12-B, Susan Road, Madina Town, Faisalabad', owner: 'Shazia Anwar', phone: '+92 300 6624158', alias: 'greenvalley.owner', amount: 22000, cycle: 'Monthly', students: 120, campuses: 1 },
];
(async () => {
  const b = await L.launch(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
  const { page, errs } = await L.uiLogin(ctx, '/login', L.env.STAGING_SA_EMAIL, L.env.STAGING_SA_PASSWORD);
  // deploy proof for e1e7a4c: module list shows with zero schools
  await page.goto(g.app + '/super-admin/features', { waitUntil: 'networkidle' }); await wait(1500); await shot(page, 'sa-features-empty');
  L.log('INFO', 'd1-features', (await page.locator('main, body').first().innerText()).replace(/\s+/g, ' ').slice(0, 400));
  for (const s of SCHOOLS) {
    if (logins()[s.key + '_OWNER_EMAIL']) { L.log('INFO', 'd1-school', s.key + ' already created, skipped'); continue; }
    await page.goto(g.app + '/super-admin/schools', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Add School/i }).first().click(); await wait(900);
    const f = page.locator('#school-form');
    for (const [n, v] of [['name', s.name], ['slug', s.slug], ['city', s.city], ['address', s.address], ['ownerName', s.owner], ['ownerPhone', s.phone], ['admin', mail(s.alias)], ['amount', s.amount], ['students', s.students]]) await f.locator(`input[name=${n}]`).fill(String(v));
    await choose(page, f.locator('.ss-wrap:has([name=cycle])'), s.cycle);
    await choose(page, f.locator('.ss-wrap:has([name=status])'), 'Active (Paid)');
    if (s.campuses > 1) { await f.getByText('Multi-Campus Network').click(); await f.locator('input[name=campCount]').fill(String(s.campuses)); }
    L.log('INFO', 'd1-school', `${s.key} AI Assistant ticked by default: ${await f.locator('input[name=mod_assistant]').isChecked()}`);
    await shot(page, `d1-${s.key}-form`);
    const res = page.waitForResponse(r => r.url().includes('/api/super-admin/schools') && r.request().method() === 'POST', { timeout: 60000 });
    await page.getByRole('button', { name: 'Create school' }).click();
    const r = await res, j = await r.json().catch(() => ({})); const o = (j.data || j).onboarding;
    if (!o) { L.log('FAIL', 'd1-school', `${s.key} create ${r.status()} ${JSON.stringify(j).slice(0, 200)}`); continue; }
    save(s.key + '_OWNER', o.principalEmail, o.tempPassword);
    L.log('PASS', 'd1-school', `${s.key} ${s.name} created (${r.status()}), email status ${JSON.stringify(o.emailStatus)}`);
    await wait(3000); await shot(page, `d1-${s.key}-after`);
  }
  await page.goto(g.app + '/super-admin/schools', { waitUntil: 'networkidle' }); await wait(2000); await shot(page, 'd1-schools-list');
  L.log('INFO', 'd1-school', 'console errors: ' + errs.length + ' ' + errs.join(' | ').slice(0, 300));
  const svc = L.serviceClient();
  L.log('INFO', 'd1-db', JSON.stringify((await svc.from('schools').select('*')).data).slice(0, 2500));
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
