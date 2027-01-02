// Day 1: each School Owner signs in, uploads the logo, adds campus admins and accountants in the real UI.
const path = require('path');
const { L, mail, save, logins, wait, shot, choose } = require('./common.cjs');
const g = L.guard('d1-owner');
const S = {
  A: { slug: 'crescent-model', crest: ['CM', '#1f4d3a'], staff: [
    ['ADMIN1', 'Nadia Hussain', 'Campus 1', 'School Admin', 'crescent.admin1', '+92 321 4471920'], ['ADMIN2', 'Faisal Akhtar', 'Campus 2', 'School Admin', 'crescent.admin2', '+92 302 8840317'], ['ADMIN3', 'Saima Riaz', 'Campus 3', 'School Admin', 'crescent.admin3', '+92 334 2096554'],
    ['ACCT1', 'Bilal Ahmed', 'Campus 1', 'Accountant', 'crescent.accounts1', '+92 300 9514086'], ['ACCT2', 'Hina Shah', 'Campus 2', 'Accountant', 'crescent.accounts2', '+92 345 6628140'], ['ACCT3', 'Usman Tariq', 'Campus 3', 'Accountant', 'crescent.accounts3', '+92 312 7753901']] },
  B: { slug: 'margalla-heights', crest: ['MH', '#23395d'], staff: [['ADMIN1', 'Rabia Khan', null, 'School Admin', 'margalla.admin', '+92 333 5570284'], ['ACCT1', 'Kamran Javed', null, 'Accountant', 'margalla.accounts', '+92 315 5039172']] },
  C: { slug: 'riverside-academy', crest: ['RL', '#6b2f2f'], staff: [['ADMIN1', 'Sana Iqbal', null, 'School Admin', 'riverside.admin', '+92 306 7310558'], ['ACCT1', 'Adnan Malik', null, 'Accountant', 'riverside.accounts', '+92 308 4412769']] },
  D: { slug: 'green-valley', crest: ['GV', '#2f5d50'], staff: [['ADMIN1', 'Khadija Noor', null, 'School Admin', 'greenvalley.admin', '+92 302 5581934'], ['ACCT1', 'Naveed Akram', null, 'Accountant', 'greenvalley.accounts', '+92 321 9043276']] },
};
(async () => {
  const b = await L.launch(); const svc = L.serviceClient();
  for (const [k, s] of Object.entries(S).filter(([k]) => !process.env.ONLY || k === process.env.ONLY)) {
    const u = logins(); const ctx = await L.newContext(b, { viewport: { width: 1440, height: 900 } });
    const { page, errs } = await L.uiLogin(ctx, `/${s.slug}/login`, u[k + '_OWNER_EMAIL'], u[k + '_OWNER_PW']);
    // logo: a simple crest drawn here and uploaded through Account Settings
    const png = path.join(L.OUT, `logo-${s.slug}.png`); const d = await b.newPage({ viewport: { width: 400, height: 400 } });
    await d.setContent(`<body style="margin:0;width:400px;height:400px;display:grid;place-items:center;background:#fff"><div style="width:340px;height:340px;border-radius:50%;background:${s.crest[1]};border:14px solid #c4a35a;display:grid;place-items:center;font:700 130px Georgia;color:#fff">${s.crest[0]}</div></body>`);
    await d.screenshot({ path: png }); await d.close();
    await page.goto(g.app + '/owner/settings', { waitUntil: 'networkidle' });
    await page.locator('label:has-text("Upload School Logo") input[type=file]').setInputFiles(png); await wait(4000);
    await page.reload({ waitUntil: 'networkidle' }); await wait(1500); await shot(page, `d1-${k}-logo`);
    const row = (await svc.from('schools').select('logo_url,name').eq('slug', s.slug).single()).data;
    L.log(row.logo_url ? 'PASS' : 'FAIL', 'd1-logo', `${k} logo saved after reload: ${!!row.logo_url} (${(row.logo_url || '').length} chars)`);
    await page.goto(g.app + '/owner/staff', { waitUntil: 'networkidle' }); await wait(1500);
    for (const [key, name, campus, role, alias, phone] of s.staff) {
      if (logins()[`${k}_${key}_EMAIL`]) continue;
      await page.getByRole('button', { name: 'Add Staff Member' }).click(); await wait(900);
      const f = page.locator('form').last();
      await f.locator('input[name=name]').fill(name);
      if (campus) await choose(page, f.locator('.ss-wrap:has([name=campus])'), campus);
      await choose(page, f.locator('.ss-wrap:has([name=role])'), role);
      await f.locator('input[name=email]').fill(mail(alias)); await f.locator('input[name=phone]').fill(phone);
      const res = page.waitForResponse(r => r.url().includes('/api/executive/staff') && r.request().method() === 'POST', { timeout: 60000 }).catch(() => null);
      await f.locator('input[name=phone]').press('Enter');
      const r = await res; const j = r ? await r.json().catch(() => ({})) : {}; const o = (j.data || j).onboarding;
      if (!o) { L.log('FAIL', 'd1-staff', `${k} ${name} ${r ? r.status() : 'no request'} ${JSON.stringify(j).slice(0, 200)}`); await shot(page, `d1-${k}-${key}-fail`); await page.reload({ waitUntil: 'networkidle' }); continue; }
      save(`${k}_${key}`, o.email, o.tempPassword); L.log('PASS', 'd1-staff', `${k} ${role} ${name} added (${r.status()})`); await wait(1500); await shot(page, `d1-${k}-${key}-added`); await page.reload({ waitUntil: 'networkidle' }); await wait(800);
    }
    await page.reload({ waitUntil: 'networkidle' }); await wait(2000); await shot(page, `d1-${k}-staff`);
    L.log('INFO', 'd1-owner', `${k} ${(await page.locator('#view, main').first().innerText()).replace(/\s+/g, ' ').slice(0, 400)}`);
    L.log('INFO', 'd1-owner', `${k} console errors ${errs.length} ${errs.join(' | ').slice(0, 300)}`); await ctx.close();
  }
  await b.close();
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
